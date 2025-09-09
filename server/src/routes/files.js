import express from 'express';
import path from 'path';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';
import { formatFileSize, deleteFile } from '../middleware/upload.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

/**
 * 文件管理路由
 * 老王我写的文件管理接口
 */

// 获取文件列表
router.get('/', async (req, res) => {
  try {
    const { type = 'all' } = req.query;
    const uploadsDir = path.join(__dirname, '../../uploads');
    
    const fileList = [];
    
    // 获取GLB文件列表
    if (type === 'all' || type === 'glb') {
      const glbDir = path.join(uploadsDir, 'glb');
      if (await fs.pathExists(glbDir)) {
        const glbFiles = await fs.readdir(glbDir);
        for (const file of glbFiles) {
          const filePath = path.join(glbDir, file);
          const stats = await fs.stat(filePath);
          
          fileList.push({
            id: path.parse(file).name,
            name: file,
            type: 'glb',
            size: stats.size,
            formattedSize: formatFileSize(stats.size),
            uploadTime: stats.birthtime.toISOString(),
            url: `/uploads/glb/${file}`
          });
        }
      }
    }
    
    // 获取贴图文件列表
    if (type === 'all' || type === 'texture') {
      const textureDir = path.join(uploadsDir, 'textures');
      if (await fs.pathExists(textureDir)) {
        const textureFiles = await fs.readdir(textureDir);
        for (const file of textureFiles) {
          // 跳过缩略图文件
          if (file.startsWith('thumb_')) continue;
          
          const filePath = path.join(textureDir, file);
          const stats = await fs.stat(filePath);
          
          fileList.push({
            id: path.parse(file).name,
            name: file,
            type: 'texture',
            size: stats.size,
            formattedSize: formatFileSize(stats.size),
            uploadTime: stats.birthtime.toISOString(),
            url: `/uploads/textures/${file}`,
            thumbnailUrl: `/uploads/textures/thumb_${file}`
          });
        }
      }
    }
    
    // 按上传时间倒序排列
    fileList.sort((a, b) => new Date(b.uploadTime) - new Date(a.uploadTime));
    
    res.json({
      message: `获取到 ${fileList.length} 个文件`,
      files: fileList,
      total: fileList.length
    });
    
  } catch (error) {
    console.error('艹！获取文件列表失败:', error);
    res.status(500).json({
      error: '获取文件列表失败',
      message: error.message
    });
  }
});

// 获取单个文件信息
router.get('/:id', async (req, res) => {
  try {
    const fileId = req.params.id;
    const { type } = req.query;
    
    const uploadsDir = path.join(__dirname, '../../uploads');
    let filePath;
    
    // 根据类型查找文件
    if (type === 'glb') {
      const glbDir = path.join(uploadsDir, 'glb');
      const files = await fs.readdir(glbDir);
      const targetFile = files.find(f => path.parse(f).name === fileId);
      if (targetFile) {
        filePath = path.join(glbDir, targetFile);
      }
    } else if (type === 'texture') {
      const textureDir = path.join(uploadsDir, 'textures');
      const files = await fs.readdir(textureDir);
      const targetFile = files.find(f => path.parse(f).name === fileId);
      if (targetFile) {
        filePath = path.join(textureDir, targetFile);
      }
    }
    
    if (!filePath || !(await fs.pathExists(filePath))) {
      return res.status(404).json({
        error: '文件不存在',
        message: `找不到ID为 ${fileId} 的文件`
      });
    }
    
    const stats = await fs.stat(filePath);
    const fileName = path.basename(filePath);
    
    res.json({
      id: fileId,
      name: fileName,
      type: type || 'unknown',
      size: stats.size,
      formattedSize: formatFileSize(stats.size),
      uploadTime: stats.birthtime.toISOString(),
      modifiedTime: stats.mtime.toISOString(),
      url: type === 'glb' ? `/uploads/glb/${fileName}` : `/uploads/textures/${fileName}`,
      ...(type === 'texture' && {
        thumbnailUrl: `/uploads/textures/thumb_${fileName}`
      })
    });
    
  } catch (error) {
    console.error('艹！获取文件信息失败:', error);
    res.status(500).json({
      error: '获取文件信息失败',
      message: error.message
    });
  }
});

// 删除文件
router.delete('/:id', async (req, res) => {
  try {
    const fileId = req.params.id;
    const { type } = req.query;
    
    if (!type) {
      return res.status(400).json({
        error: '参数错误',
        message: '必须指定文件类型 (glb 或 texture)'
      });
    }
    
    const uploadsDir = path.join(__dirname, '../../uploads');
    let filePath;
    let thumbnailPath;
    
    if (type === 'glb') {
      const glbDir = path.join(uploadsDir, 'glb');
      const files = await fs.readdir(glbDir);
      const targetFile = files.find(f => path.parse(f).name === fileId);
      if (targetFile) {
        filePath = path.join(glbDir, targetFile);
      }
    } else if (type === 'texture') {
      const textureDir = path.join(uploadsDir, 'textures');
      const files = await fs.readdir(textureDir);
      const targetFile = files.find(f => path.parse(f).name === fileId);
      if (targetFile) {
        filePath = path.join(textureDir, targetFile);
        thumbnailPath = path.join(textureDir, `thumb_${targetFile}`);
      }
    }
    
    if (!filePath) {
      return res.status(404).json({
        error: '文件不存在',
        message: `找不到ID为 ${fileId} 的文件`
      });
    }
    
    // 删除主文件
    const deleted = await deleteFile(filePath);
    if (!deleted) {
      return res.status(500).json({
        error: '删除失败',
        message: '文件删除失败，可能文件不存在'
      });
    }
    
    // 如果是贴图文件，也删除缩略图
    if (thumbnailPath && await fs.pathExists(thumbnailPath)) {
      await deleteFile(thumbnailPath);
    }
    
    res.json({
      message: '文件删除成功！',
      deletedFileId: fileId,
      deletedFiles: thumbnailPath ? [filePath, thumbnailPath] : [filePath]
    });
    
  } catch (error) {
    console.error('艹！删除文件失败:', error);
    res.status(500).json({
      error: '删除文件失败',
      message: error.message
    });
  }
});

// 清理临时文件
router.post('/cleanup', async (req, res) => {
  try {
    const tempDir = path.join(__dirname, '../../uploads/temp');
    
    if (await fs.pathExists(tempDir)) {
      await fs.emptyDir(tempDir);
      console.log('临时文件清理完成');
    }
    
    res.json({
      message: '临时文件清理完成！'
    });
    
  } catch (error) {
    console.error('艹！清理临时文件失败:', error);
    res.status(500).json({
      error: '清理临时文件失败',
      message: error.message
    });
  }
});

export default router;