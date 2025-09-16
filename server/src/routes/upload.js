import express from 'express';
import { uploadGLB, uploadTexture, formatFileSize } from '../middleware/upload.js';
import { parseGLBFile } from '../services/glbParser.js';
import { processImageFile } from '../services/imageProcessor.js';

const router = express.Router();

/**
 * GLB文件上传接口
 * 老王我专门处理3D模型文件上传的接口
 */
router.post('/glb', uploadGLB, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        error: '没有文件',
        message: '憨批！你没选择GLB文件就想上传？'
      });
    }

    const file = req.file;
    console.log(`GLB文件上传成功: ${file.filename} (${formatFileSize(file.size)})`);

    // 解析GLB文件
    const modelData = await parseGLBFile(file.path);

    res.json({
      message: 'GLB文件上传成功！老王我已经解析好了',
      file: {
        id: file.filename.split('.')[0], // 使用文件名作为ID
        originalName: file.originalname,
        filename: file.filename,
        size: file.size,
        formattedSize: formatFileSize(file.size),
        mimetype: file.mimetype,
        uploadTime: new Date().toISOString(),
        url: `/uploads/glb/${file.filename}`
      },
      modelData: {
        nodes: modelData.nodes,
        meshes: modelData.meshes,
        materials: modelData.materials,
        textures: modelData.textures,
        animations: modelData.animations,
        metadata: {
          triangleCount: modelData.triangleCount,
          vertexCount: modelData.vertexCount,
          boundingBox: modelData.boundingBox
        }
      }
    });

  } catch (error) {
    console.error('艹！GLB文件处理失败:', error);
    res.status(500).json({
      error: 'GLB文件处理失败',
      message: '老王我处理GLB文件时出错了: ' + error.message
    });
  }
});

/**
 * 贴图文件上传接口
 * 老王我处理贴图文件上传的接口
 */
router.post('/texture', uploadTexture, async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: '没有文件',
        message: '你没选择贴图文件就想上传？'
      });
    }

    const file = req.file;
    console.log(`贴图文件上传成功: ${file.filename} (${formatFileSize(file.size)})`);

    // 处理图片文件，生成缩略图和获取尺寸信息
    const imageInfo = await processImageFile(file.path);

    res.json({
      success: true,
      message: '贴图文件上传成功！',
      data: {
        id: file.filename.split('.')[0],
        originalName: file.originalname,
        filename: file.filename,
        size: file.size,
        formattedSize: formatFileSize(file.size),
        mimetype: file.mimetype,
        uploadTime: new Date().toISOString(),
        url: `/uploads/textures/${file.filename}`,
        thumbnailUrl: `/uploads/textures/thumb_${file.filename}`
      },
      imageInfo: {
        width: imageInfo.width,
        height: imageInfo.height,
        format: imageInfo.format,
        hasAlpha: imageInfo.hasAlpha,
        channels: imageInfo.channels
      }
    });

  } catch (error) {
    console.error('艹！贴图文件处理失败:', error);
    res.status(500).json({
      success: false,
      error: '贴图文件处理失败',
      message: '老王我处理贴图文件时出错了: ' + error.message
    });
  }
});

/**
 * 获取上传进度 (WebSocket或Server-Sent Events的替代方案)
 * 暂时用轮询方式实现，后面可以优化成WebSocket
 */
router.get('/progress/:uploadId', (req, res) => {
  const uploadId = req.params.uploadId;
  
  // 这里应该从缓存或数据库中获取上传进度
  // 暂时返回模拟数据
  res.json({
    uploadId,
    progress: 100,
    status: 'completed',
    message: '文件上传完成'
  });
});

export default router;