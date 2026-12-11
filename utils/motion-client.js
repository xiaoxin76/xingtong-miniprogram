// 星瞳动作分析 · 云托管异步轮询封装
// 链路：本地视频 → 云存储临时文件 → 提交异步任务(1s内返回) → 每2秒轮询结果 → 删除临时云文件

const CONFIG = {
  CLOUDRUN_ENV: 'prod-d8gkudx413e5cead2',
  CLOUDRUN_SERVICE: 'xingtong-motion',
  USE_LOCAL_DEV: false,
  LOCAL_BASE_URL: 'http://127.0.0.1:80',
  POLL_INTERVAL_MS: 2000,
  MAX_WAIT_SEC: 120
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function uploadToCloud(localPath, task) {
  const ext = (String(localPath || '').match(/\.[a-zA-Z0-9]+$/) || ['.mp4'])[0]
  const cloudPath = `motion-tmp/${task}_${Date.now()}_${Math.floor(Math.random() * 10000)}${ext}`
  return wx.cloud.uploadFile({
    cloudPath: cloudPath,
    filePath: localPath
  }).then((upRes) => {
    const fileID = upRes.fileID
    return wx.cloud.getTempFileURL({ fileList: [fileID] }).then((urlRes) => {
      const item = urlRes && urlRes.fileList && urlRes.fileList[0]
      if (!item || !item.tempFileURL) {
        throw new Error('获取视频临时链接失败')
      }
      return { fileID: fileID, tempFileURL: item.tempFileURL }
    })
  })
}

function removeTempCloudFile(fileID) {
  if (!fileID || !wx.cloud || typeof wx.cloud.deleteFile !== 'function') return
  wx.cloud.deleteFile({ fileList: [fileID] }).catch(() => {})
}

function callApi(method, path, data) {
  if (CONFIG.USE_LOCAL_DEV) {
    return new Promise((resolve, reject) => {
      wx.request({
        url: CONFIG.LOCAL_BASE_URL + path,
        method: method,
        timeout: 15000,
        data: method === 'GET' ? undefined : data,
        success: (res) => resolve(res.data),
        fail: (err) => reject(new Error(err.errMsg || '本地服务连接失败'))
      })
    })
  }

  return new Promise((resolve, reject) => {
    wx.cloud.callContainer({
      config: { env: CONFIG.CLOUDRUN_ENV },
      path: path,
      header: {
        'X-WX-SERVICE': CONFIG.CLOUDRUN_SERVICE,
        'content-type': 'application/json'
      },
      method: method,
      data: method === 'GET' ? undefined : data,
      timeout: 15000,
      success: (res) => resolve(res.data),
      fail: (err) => reject(new Error(err.errMsg || '云托管服务调用失败'))
    })
  })
}

async function analyzeVideo(localPath, params, onStep) {
  const step = typeof onStep === 'function' ? onStep : () => {}
  step('正在上传视频到云端安全临时区…')
  const uploaded = await uploadToCloud(localPath, params.task || 'motion')

  try {
    step('正在提交动作分析任务…')
    const startRes = await callApi('POST', '/api/analyze/start', Object.assign({}, params, {
      video_url: uploaded.tempFileURL
    }))
    if (!startRes || !startRes.ok || !startRes.job_id) {
      throw new Error((startRes && startRes.error) || '提交分析任务失败')
    }

    const jobId = startRes.job_id
    const startTs = Date.now()
    let consecutiveNetErrors = 0

    while ((Date.now() - startTs) / 1000 < CONFIG.MAX_WAIT_SEC) {
      await sleep(CONFIG.POLL_INTERVAL_MS)
      const elapsed = Math.max(1, Math.round((Date.now() - startTs) / 1000))

      let statusRes
      try {
        statusRes = await callApi('GET', '/api/analyze/status?job_id=' + encodeURIComponent(jobId))
        consecutiveNetErrors = 0
      } catch (netErr) {
        consecutiveNetErrors += 1
        if (consecutiveNetErrors >= 3) {
          throw netErr
        }
        step('网络波动，正在重新查询进度（' + elapsed + 's）…')
        continue
      }

      if (!statusRes || !statusRes.ok) {
        throw new Error((statusRes && statusRes.error) || '查询分析状态失败')
      }

      if (statusRes.status === 'done') {
        if (!statusRes.result || !statusRes.result.ok) {
          throw new Error('分析已完成但未返回有效结果')
        }
        return statusRes.result
      }

      if (statusRes.status === 'error') {
        throw new Error(statusRes.error || '动作分析失败')
      }

      step((statusRes.stage || 'AI 正在逐帧分析动作…') + '（' + elapsed + 's）')
    }

    throw new Error('视频分析耗时超过 2 分钟，建议截取 15 秒以内的关键片段重试')
  } finally {
    removeTempCloudFile(uploaded.fileID)
  }
}

module.exports = {
  CONFIG,
  analyzeVideo
}