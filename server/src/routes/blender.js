import express from 'express';
import blenderService from '../services/blenderService.js';
import multer from 'multer';
import path from 'path';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// 临时文件存储配置
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadsDir = path.join(__dirname, '../../uploads/temp');
    await fs.ensureDir(uploadsDir);
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, `${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = {
      'model': ['.glb', '.gltf', '.obj', '.fbx'],
      'texture': ['.png', '.jpg', '.jpeg', '.tiff'],
      'mask': ['.png', '.jpg', '.jpeg']
    };

    const ext = path.extname(file.originalname).toLowerCase();
    const fieldName = file.fieldname;

    if (allowedTypes[fieldName] && allowedTypes[fieldName].includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error(`不支持的文件格式: ${ext} for field ${fieldName}`));
    }
  }
});

/**
 * 检查Blender系统状态
 * GET /api/blender/status
 */
router.get('/status', async (req, res) => {
  try {
    const systemInfo = await blenderService.getSystemInfo();

    res.json({
      success: true,
      data: systemInfo,
      message: systemInfo.blender.available ? 'Blender可用' : 'Blender不可用'
    });
  } catch (error) {
    console.error('获取Blender状态失败:', error);
    res.status(500).json({
      success: false,
      message: '获取系统状态失败',
      error: error.message
    });
  }
});

/**
 * 生成六视图
 * POST /api/blender/six-views
 */
router.post('/six-views', upload.single('model'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: '请上传3D模型文件'
      });
    }

    const modelPath = req.file.path;
    const options = {
      resolution: parseInt(req.body.resolution) || 1024,
      samples: parseInt(req.body.samples) || 64,
      outputFormat: req.body.format || 'PNG',
      transparent: req.body.transparent !== 'false',
      lighting: req.body.lighting || 'studio'
    };

    console.log('开始生成六视图:', { modelPath, options });

    const result = await blenderService.generateSixViews(modelPath, options);

    if (result.success) {
      // 清理临时模型文件
      await fs.remove(modelPath).catch(() => {});

      res.json({
        success: true,
        data: {
          views: result.results,
          metadata: result.metadata,
          outputDir: result.outputDir
        },
        message: '六视图生成成功'
      });
    } else {
      throw new Error('六视图生成失败');
    }

  } catch (error) {
    console.error('六视图生成失败:', error);

    // 清理文件
    if (req.file) {
      await fs.remove(req.file.path).catch(() => {});
    }

    res.status(500).json({
      success: false,
      message: '六视图生成失败',
      error: error.message
    });
  }
});

/**
 * 合成贴图
 * POST /api/blender/composite-textures
 */
router.post('/composite-textures',
  upload.fields([
    { name: 'maskImages', maxCount: 10 },
    { name: 'textureImages', maxCount: 10 }
  ]),
  async (req, res) => {
    try {
      const { viewImages, transforms, enhancements } = req.body;

      // 解析JSON字段
      const parsedViewImages = JSON.parse(viewImages || '{}');
      const parsedTransforms = JSON.parse(transforms || '{}');
      const parsedEnhancements = JSON.parse(enhancements || '{}');

      // 组织上传的文件
      const maskFiles = req.files.maskImages || [];
      const textureFiles = req.files.textureImages || [];

      const textureData = {
        viewImages: parsedViewImages,
        maskImages: this.organizeMaskFiles(maskFiles),
        textureImages: this.organizeTextureFiles(textureFiles),
        transforms: parsedTransforms,
        enhancements: parsedEnhancements
      };

      console.log('开始合成贴图:', { fileCount: maskFiles.length + textureFiles.length });

      const result = await blenderService.compositeTextures(textureData);

      // 清理上传的临时文件
      await this.cleanupFiles([...maskFiles, ...textureFiles]);

      res.json({
        success: true,
        data: result,
        message: '贴图合成成功'
      });

    } catch (error) {
      console.error('贴图合成失败:', error);

      // 清理上传的文件
      if (req.files) {
        const allFiles = [...(req.files.maskImages || []), ...(req.files.textureImages || [])];
        await this.cleanupFiles(allFiles);
      }

      res.status(500).json({
        success: false,
        message: '贴图合成失败',
        error: error.message
      });
    }
  }
);

/**
 * 应用投影到3D模型
 * POST /api/blender/apply-projections
 */
router.post('/apply-projections', upload.single('model'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        message: '请上传3D模型文件'
      });
    }

    const modelPath = req.file.path;
    const { projections } = req.body;

    if (!projections) {
      return res.status(400).json({
        success: false,
        message: '缺少投影数据'
      });
    }

    const parsedProjections = JSON.parse(projections);

    console.log('开始应用投影:', { modelPath, projectionViews: Object.keys(parsedProjections) });

    const result = await blenderService.applyTextureProjections(modelPath, parsedProjections);

    // 清理临时模型文件
    await fs.remove(modelPath).catch(() => {});

    if (result.success) {
      res.json({
        success: true,
        data: {
          outputPath: result.outputPath,
          downloadUrl: `/temp/${path.basename(result.outputPath)}`,
          metadata: result.metadata
        },
        message: '投影应用成功'
      });
    } else {
      throw new Error('投影应用失败');
    }

  } catch (error) {
    console.error('投影应用失败:', error);

    // 清理文件
    if (req.file) {
      await fs.remove(req.file.path).catch(() => {});
    }

    res.status(500).json({
      success: false,
      message: '投影应用失败',
      error: error.message
    });
  }
});

/**
 * 完整六视图贴图处理流程
 * POST /api/blender/process-six-view-textures
 */
router.post('/process-six-view-textures',
  upload.fields([
    { name: 'model', maxCount: 1 },
    { name: 'maskImages', maxCount: 10 },
    { name: 'textureImages', maxCount: 10 }
  ]),
  async (req, res) => {
    try {
      const modelFile = req.files.model?.[0];
      if (!modelFile) {
        return res.status(400).json({
          success: false,
          message: '请上传3D模型文件'
        });
      }

      const maskFiles = req.files.maskImages || [];
      const textureFiles = req.files.textureImages || [];

      const {
        renderOptions = '{}',
        transforms = '{}',
        enhancements = '{}'
      } = req.body;

      // 解析参数
      const parsedRenderOptions = JSON.parse(renderOptions);
      const parsedTransforms = JSON.parse(transforms);
      const parsedEnhancements = JSON.parse(enhancements);

      const textureData = {
        maskImages: this.organizeMaskFiles(maskFiles),
        textureImages: this.organizeTextureFiles(textureFiles),
        transforms: parsedTransforms,
        enhancements: parsedEnhancements
      };

      console.log('开始完整六视图贴图处理流程...');

      const result = await blenderService.processSixViewTextures(
        modelFile.path,
        textureData,
        parsedRenderOptions
      );

      // 清理上传的临时文件
      await this.cleanupFiles([modelFile, ...maskFiles, ...textureFiles]);

      if (result.success) {
        res.json({
          success: true,
          data: {
            outputPath: result.outputPath,
            downloadUrl: `/temp/${path.basename(result.outputPath)}`,
            sixViews: result.sixViews,
            compositeResults: result.compositeResults,
            metadata: result.metadata
          },
          message: '六视图贴图处理完成'
        });
      } else {
        throw new Error('六视图贴图处理失败');
      }

    } catch (error) {
      console.error('六视图贴图处理失败:', error);

      // 清理上传的文件
      if (req.files) {
        const allFiles = [
          ...(req.files.model || []),
          ...(req.files.maskImages || []),
          ...(req.files.textureImages || [])
        ];
        await this.cleanupFiles(allFiles);
      }

      res.status(500).json({
        success: false,
        message: '六视图贴图处理失败',
        error: error.message
      });
    }
  }
);

/**
 * 清理临时文件夹
 * DELETE /api/blender/cleanup/:tempId
 */
router.delete('/cleanup/:tempId', async (req, res) => {
  try {
    const { tempId } = req.params;
    const tempDir = path.join(__dirname, '../../temp', tempId);

    if (await fs.pathExists(tempDir)) {
      await fs.remove(tempDir);
      res.json({
        success: true,
        message: '临时文件清理成功'
      });
    } else {
      res.status(404).json({
        success: false,
        message: '临时文件夹不存在'
      });
    }

  } catch (error) {
    console.error('清理临时文件失败:', error);
    res.status(500).json({
      success: false,
      message: '清理临时文件失败',
      error: error.message
    });
  }
});

// 辅助方法
router.organizeMaskFiles = function(maskFiles) {
  const organized = {};

  maskFiles.forEach((file, index) => {
    // 从文件名或请求参数中确定视图名称
    const viewName = file.originalname.split('_')[0] || `mask_${index}`;
    const view = this.getViewFromName(viewName);

    if (!organized[view]) {
      organized[view] = [];
    }

    organized[view].push({
      imagePath: file.path,
      originalName: file.originalname,
      size: file.size
    });
  });

  return organized;
};

router.organizeTextureFiles = function(textureFiles) {
  const organized = {};

  textureFiles.forEach((file, index) => {
    const viewName = file.originalname.split('_')[0] || `texture_${index}`;
    const view = this.getViewFromName(viewName);

    if (!organized[view]) {
      organized[view] = [];
    }

    organized[view].push({
      imagePath: file.path,
      originalName: file.originalname,
      size: file.size
    });
  });

  return organized;
};

router.getViewFromName = function(name) {
  const viewMap = {
    'front': 'front',
    'back': 'back',
    'left': 'left',
    'right': 'right',
    'top': 'top',
    'bottom': 'bottom',
    '前': 'front',
    '后': 'back',
    '左': 'left',
    '右': 'right',
    '顶': 'top',
    '底': 'bottom'
  };

  for (const [key, value] of Object.entries(viewMap)) {
    if (name.toLowerCase().includes(key)) {
      return value;
    }
  }

  return 'front'; // 默认前视图
};

router.cleanupFiles = async function(files) {
  for (const file of files) {
    if (file && file.path) {
      await fs.remove(file.path).catch(() => {});
    }
  }
};

export default router;