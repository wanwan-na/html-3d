import sharp from 'sharp';
import path from 'path';
import fs from 'fs-extra';

/**
 * 图片处理服务
 * 老王我写的专业图片处理工具
 */

/**
 * 处理图片文件
 * @param {string} filePath - 图片文件路径
 * @returns {Object} 图片信息
 */
export const processImageFile = async (filePath) => {
  try {
    console.log(`开始处理图片文件: ${filePath}`);

    // 获取图片基本信息
    const metadata = await sharp(filePath).metadata();
    
    // 生成缩略图
    await generateThumbnail(filePath);
    
    // 优化图片（如果需要）
    // await optimizeImage(filePath);

    console.log(`图片处理成功: ${metadata.width}x${metadata.height} ${metadata.format}`);

    return {
      width: metadata.width,
      height: metadata.height,
      format: metadata.format,
      hasAlpha: metadata.hasAlpha || false,
      channels: metadata.channels,
      density: metadata.density,
      space: metadata.space,
      depth: metadata.depth
    };

  } catch (error) {
    console.error('艹！图片处理失败:', error);
    throw new Error(`图片处理失败: ${error.message}`);
  }
};

/**
 * 生成缩略图
 * @param {string} filePath - 原图片路径
 * @param {number} size - 缩略图尺寸
 */
export const generateThumbnail = async (filePath, size = 150) => {
  try {
    const dir = path.dirname(filePath);
    const ext = path.extname(filePath);
    const baseName = path.basename(filePath, ext);
    const thumbnailPath = path.join(dir, `thumb_${baseName}${ext}`);

    await sharp(filePath)
      .resize(size, size, {
        fit: 'cover',
        position: 'center'
      })
      .jpeg({ quality: 85 })
      .toFile(thumbnailPath);

    console.log(`缩略图生成成功: ${thumbnailPath}`);
    return thumbnailPath;

  } catch (error) {
    console.error('艹！缩略图生成失败:', error);
    throw error;
  }
};

/**
 * 优化图片文件
 * @param {string} filePath - 图片文件路径
 * @param {Object} options - 优化选项
 */
export const optimizeImage = async (filePath, options = {}) => {
  try {
    const {
      quality = 85,
      progressive = true,
      stripMetadata = true
    } = options;

    const tempPath = filePath + '.tmp';

    await sharp(filePath)
      .jpeg({ 
        quality, 
        progressive,
        mozjpeg: true 
      })
      .png({ 
        compressionLevel: 9,
        progressive 
      })
      .withMetadata(!stripMetadata)
      .toFile(tempPath);

    // 检查优化后的文件大小
    const originalStats = await fs.stat(filePath);
    const optimizedStats = await fs.stat(tempPath);

    if (optimizedStats.size < originalStats.size) {
      // 如果优化后更小，替换原文件
      await fs.move(tempPath, filePath, { overwrite: true });
      console.log(`图片优化成功，文件大小减少了 ${(originalStats.size - optimizedStats.size)} 字节`);
    } else {
      // 如果没有变小，删除临时文件
      await fs.remove(tempPath);
      console.log('图片优化后没有减少文件大小，保持原文件');
    }

  } catch (error) {
    console.error('艹！图片优化失败:', error);
    throw error;
  }
};

/**
 * 调整图片尺寸
 * @param {string} filePath - 图片路径
 * @param {number} width - 目标宽度
 * @param {number} height - 目标高度
 * @param {string} outputPath - 输出路径
 */
export const resizeImage = async (filePath, width, height, outputPath) => {
  try {
    await sharp(filePath)
      .resize(width, height, {
        fit: 'contain',
        background: { r: 255, g: 255, b: 255, alpha: 0 }
      })
      .toFile(outputPath);

    console.log(`图片尺寸调整成功: ${width}x${height}`);
    return outputPath;

  } catch (error) {
    console.error('艹！图片尺寸调整失败:', error);
    throw error;
  }
};

/**
 * 转换图片格式
 * @param {string} filePath - 原图片路径
 * @param {string} format - 目标格式 (jpeg, png, webp)
 * @param {string} outputPath - 输出路径
 */
export const convertImageFormat = async (filePath, format, outputPath) => {
  try {
    let pipeline = sharp(filePath);

    switch (format.toLowerCase()) {
      case 'jpeg':
      case 'jpg':
        pipeline = pipeline.jpeg({ quality: 90 });
        break;
      case 'png':
        pipeline = pipeline.png({ compressionLevel: 6 });
        break;
      case 'webp':
        pipeline = pipeline.webp({ quality: 90 });
        break;
      default:
        throw new Error(`不支持的格式: ${format}`);
    }

    await pipeline.toFile(outputPath);
    console.log(`图片格式转换成功: ${format}`);
    return outputPath;

  } catch (error) {
    console.error('艹！图片格式转换失败:', error);
    throw error;
  }
};

/**
 * 获取图片颜色分析
 * @param {string} filePath - 图片路径
 * @returns {Object} 颜色分析结果
 */
export const analyzeImageColors = async (filePath) => {
  try {
    const { dominant } = await sharp(filePath)
      .resize(100, 100)
      .raw()
      .ensureAlpha()
      .toBuffer({ resolveWithObject: true });

    // 这里可以添加更复杂的颜色分析逻辑
    // 目前只返回基础信息
    return {
      hasDominantColor: true,
      averageBrightness: 128, // 0-255
      colorfulness: 0.5 // 0-1
    };

  } catch (error) {
    console.error('艹！图片颜色分析失败:', error);
    throw error;
  }
};