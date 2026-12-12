// 轻量 VAD（语音活动检测）：从视频里找出「成人开口说话」的起始时刻，作为呼名反应的候选打点
// 纯前端实现：读取视频 → 解码音轨 → 20ms 短时能量 → 自适应阈值找上升沿 → 合并相邻
// 只做「有没有人说话」的判断，不识别内容；最终由家长逐条确认，避免误打点污染评分

const FRAME_SEC = 0.02 // 20ms 一帧
const MIN_GAP_SEC = 0.8 // 两次呼名至少间隔 0.8s
const MIN_RUN_FRAMES = 3 // 至少连续 60ms 才算一次开口
const MAX_CANDIDATES = 8

function readAsArrayBuffer(path) {
  return new Promise((resolve, reject) => {
    if (!wx.getFileSystemManager) {
      reject(new Error('当前环境无法读取视频文件'))
      return
    }
    wx.getFileSystemManager().readFile({
      filePath: path,
      success: (res) => resolve(res.data),
      fail: (err) => reject(new Error((err && err.errMsg) || '读取视频失败'))
    })
  })
}

function decodeAudio(path) {
  return new Promise((resolve, reject) => {
    if (typeof wx.createWebAudioContext !== 'function') {
      reject(new Error('当前微信版本不支持音频解析，请手动打点'))
      return
    }
    let ctx
    try {
      ctx = wx.createWebAudioContext()
    } catch (e) {
      reject(new Error('音频解析初始化失败'))
      return
    }

    const fail = () => reject(new Error('这段视频的音轨解析不了，换一段手机拍摄的视频或手动打点'))
    const done = (audioBuffer) => {
      if (!audioBuffer || typeof audioBuffer.getChannelData !== 'function') {
        fail()
        return
      }
      try {
        resolve({
          data: audioBuffer.getChannelData(0),
          sampleRate: audioBuffer.sampleRate || 44100,
          duration: audioBuffer.duration || 0
        })
      } catch (e) {
        fail()
      }
    }

    readAsArrayBuffer(path).then((buffer) => {
      try {
        const ret = ctx.decodeAudioData(buffer, done, fail)
        // 新版本基础库返回 Promise，两种写法都兼容
        if (ret && typeof ret.then === 'function') {
          ret.then(done).catch(fail)
        }
      } catch (e) {
        fail()
      }
    }).catch(reject)
  })
}

// 短时能量 → 自适应阈值 → 找「静音转有声」的上升沿
function findOnsets(data, sampleRate) {
  const frameSize = Math.max(256, Math.round(sampleRate * FRAME_SEC))
  const frameCount = Math.floor(data.length / frameSize)
  if (frameCount < 5) return []

  const energy = new Array(frameCount)
  for (let i = 0; i < frameCount; i++) {
    const start = i * frameSize
    let sum = 0
    for (let j = 0; j < frameSize; j++) {
      const v = data[start + j]
      sum += v * v
    }
    energy[i] = Math.sqrt(sum / frameSize)
  }

  const sorted = energy.slice().sort((a, b) => a - b)
  const quiet = sorted[Math.floor(sorted.length * 0.6)] || 0
  const loud = sorted[Math.floor(sorted.length * 0.98)] || 0
  // 阈值取「底噪的 2.5 倍 / 峰值 20% / 最小 0.008」三者最大，兼顾安静和嘈杂环境
  const threshold = Math.max(quiet * 2.5, loud * 0.2, 0.008)

  const onsets = []
  let run = 0
  for (let i = 0; i < frameCount; i++) {
    if (energy[i] >= threshold) {
      run += 1
      if (run === MIN_RUN_FRAMES) {
        const sec = ((i - MIN_RUN_FRAMES + 1) * frameSize) / sampleRate
        const last = onsets[onsets.length - 1]
        if (last === undefined || sec - last >= MIN_GAP_SEC) {
          onsets.push(Math.round(sec * 10) / 10)
        }
        if (onsets.length >= MAX_CANDIDATES) break
      }
    } else {
      run = 0
    }
  }
  return onsets
}

/**
 * 检测视频里的说话起始时刻
 * @param {string} videoPath 本地视频路径（tempFilePath）
 * @returns {Promise<number[]>} 秒数数组，已按时间升序、去重
 */
function detectCallCandidates(videoPath) {
  if (!videoPath) return Promise.reject(new Error('请先选择视频'))
  return decodeAudio(videoPath).then((audio) => {
    const onsets = findOnsets(audio.data, audio.sampleRate)
    // 掐掉开头 0.3s 内的杂音（按播放起点的环境声）
    return onsets.filter((sec) => sec > 0.3)
  })
}

module.exports = {
  detectCallCandidates: detectCallCandidates
}
