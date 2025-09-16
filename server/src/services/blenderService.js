import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs-extra';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Blender服务类
 * 使用Blender Python API进行3D模型处理和渲染
 */
class BlenderService {
  constructor() {
    // Blender可执行文件路径 - 需要用户配置
    this.blenderPath = process.env.BLENDER_PATH || 'blender';
    this.scriptsDir = path.join(__dirname, '../../scripts/blender');
    this.tempDir = path.join(__dirname, '../../temp');

    // 确保目录存在
    fs.ensureDirSync(this.scriptsDir);
    fs.ensureDirSync(this.tempDir);
  }

  /**
   * 检查Blender是否可用
   */
  async checkBlenderAvailable() {
    return new Promise((resolve) => {
      const blender = spawn(this.blenderPath, ['--version'], { stdio: 'pipe' });

      let output = '';
      blender.stdout.on('data', (data) => {
        output += data.toString();
      });

      blender.on('close', (code) => {
        resolve({
          available: code === 0,
          version: code === 0 ? this.extractVersion(output) : null
        });
      });

      blender.on('error', () => {
        resolve({ available: false, version: null });
      });
    });
  }

  /**
   * 从输出中提取Blender版本
   */
  extractVersion(output) {
    const match = output.match(/Blender (\d+\.\d+\.\d+)/);
    return match ? match[1] : 'Unknown';
  }

  /**
   * 生成3D模型的六视图
   * @param {string} modelPath - 3D模型文件路径
   * @param {Object} options - 渲染选项
   * @returns {Promise<Object>} 渲染结果
   */
  async generateSixViews(modelPath, options = {}) {
    const {
      resolution = 1024,
      samples = 64,
      outputFormat = 'PNG',
      transparent = true,
      lighting = 'studio'
    } = options;

    const outputDir = path.join(this.tempDir, `sixviews_${Date.now()}`);
    await fs.ensureDir(outputDir);

    const scriptPath = path.join(this.scriptsDir, 'six_view_render.py');

    // 创建渲染脚本参数
    const scriptArgs = [
      '--background',
      '--python', scriptPath,
      '--',
      '--model', modelPath,
      '--output', outputDir,
      '--resolution', resolution.toString(),
      '--samples', samples.toString(),
      '--format', outputFormat.toLowerCase(),
      '--transparent', transparent.toString(),
      '--lighting', lighting
    ];

    return new Promise((resolve, reject) => {
      const blender = spawn(this.blenderPath, scriptArgs);

      let stdout = '';
      let stderr = '';

      blender.stdout.on('data', (data) => {
        stdout += data.toString();
        console.log('[Blender]', data.toString().trim());
      });

      blender.stderr.on('data', (data) => {
        stderr += data.toString();
        console.error('[Blender Error]', data.toString().trim());
      });

      blender.on('close', async (code) => {
        if (code === 0) {
          try {
            const results = await this.collectSixViewResults(outputDir);
            resolve({
              success: true,
              results,
              outputDir,
              metadata: this.parseBlenderOutput(stdout)
            });
          } catch (error) {
            reject(new Error(`Failed to collect results: ${error.message}`));
          }
        } else {
          reject(new Error(`Blender process failed with code ${code}: ${stderr}`));
        }
      });

      blender.on('error', (error) => {
        reject(new Error(`Failed to start Blender: ${error.message}`));
      });
    });
  }

  /**
   * 收集六视图渲染结果
   */
  async collectSixViewResults(outputDir) {
    const views = ['front', 'back', 'left', 'right', 'top', 'bottom'];
    const results = {};

    for (const view of views) {
      const imagePath = path.join(outputDir, `${view}.png`);
      const metadataPath = path.join(outputDir, `${view}_metadata.json`);

      if (await fs.pathExists(imagePath)) {
        const imageStats = await fs.stat(imagePath);
        let metadata = {};

        if (await fs.pathExists(metadataPath)) {
          metadata = await fs.readJson(metadataPath);
        }

        results[view] = {
          imagePath,
          imageUrl: `/temp/sixviews_${path.basename(outputDir)}/${view}.png`,
          size: imageStats.size,
          metadata
        };
      }
    }

    return results;
  }

  /**
   * 解析Blender输出信息
   */
  parseBlenderOutput(output) {
    const metadata = {
      renderTime: null,
      boundingBox: null,
      vertexCount: null,
      faceCount: null
    };

    // 提取渲染时间
    const timeMatch = output.match(/Render time: ([\d.]+) seconds/);
    if (timeMatch) {
      metadata.renderTime = parseFloat(timeMatch[1]);
    }

    // 提取模型信息
    const bboxMatch = output.match(/Bounding box: \[([\d.,\s-]+)\]/);
    if (bboxMatch) {
      const coords = bboxMatch[1].split(',').map(n => parseFloat(n.trim()));
      metadata.boundingBox = {
        min: { x: coords[0], y: coords[1], z: coords[2] },
        max: { x: coords[3], y: coords[4], z: coords[5] }
      };
    }

    const vertexMatch = output.match(/Vertices: (\d+)/);
    if (vertexMatch) {
      metadata.vertexCount = parseInt(vertexMatch[1]);
    }

    const faceMatch = output.match(/Faces: (\d+)/);
    if (faceMatch) {
      metadata.faceCount = parseInt(faceMatch[1]);
    }

    return metadata;
  }

  /**
   * 将贴图投影到3D模型
   * @param {string} modelPath - 原始3D模型路径
   * @param {Object} projections - 六视图投影数据
   * @returns {Promise<string>} 处理后的模型路径
   */
  async applyTextureProjections(modelPath, projections) {
    const outputPath = path.join(
      this.tempDir,
      `projected_${Date.now()}_${path.basename(modelPath)}`
    );

    const scriptPath = path.join(this.scriptsDir, 'texture_projection.py');
    const projectionsFile = path.join(this.tempDir, `projections_${Date.now()}.json`);

    // 保存投影数据到文件
    await fs.writeJson(projectionsFile, projections);

    const scriptArgs = [
      '--background',
      '--python', scriptPath,
      '--',
      '--model', modelPath,
      '--projections', projectionsFile,
      '--output', outputPath
    ];

    return new Promise((resolve, reject) => {
      const blender = spawn(this.blenderPath, scriptArgs);

      let stdout = '';
      let stderr = '';

      blender.stdout.on('data', (data) => {
        stdout += data.toString();
        console.log('[Blender Projection]', data.toString().trim());
      });

      blender.stderr.on('data', (data) => {
        stderr += data.toString();
        console.error('[Blender Projection Error]', data.toString().trim());
      });

      blender.on('close', async (code) => {
        if (code === 0) {
          // 清理临时投影文件
          await fs.remove(projectionsFile).catch(() => {});

          resolve({
            success: true,
            outputPath,
            metadata: this.parseBlenderOutput(stdout)
          });
        } else {
          reject(new Error(`Blender projection failed with code ${code}: ${stderr}`));
        }
      });

      blender.on('error', (error) => {
        reject(new Error(`Failed to start Blender projection: ${error.message}`));
      });
    });
  }

  /**
   * 批量处理六视图贴图应用
   * @param {string} modelPath - 3D模型路径
   * @param {Object} textureData - 贴图数据
   * @returns {Promise<string>} 处理后的模型
   */
  async processSixViewTextures(modelPath, textureData) {
    const {
      viewImages,  // 六视图原始图像
      maskImages,  // 蒙版图像
      textureImages, // 贴图图像
      transforms   // 变换参数
    } = textureData;

    // 1. 首先生成六视图（如果需要）
    let sixViewResults;
    if (!viewImages) {
      sixViewResults = await this.generateSixViews(modelPath);
      if (!sixViewResults.success) {
        throw new Error('Failed to generate six views');
      }
    }

    // 2. 使用PIL/OpenCV处理图像合成
    const compositeImages = await this.compositeTextures({
      viewImages: viewImages || sixViewResults.results,
      maskImages,
      textureImages,
      transforms
    });

    // 3. 将合成结果投影回3D模型
    const projectionResult = await this.applyTextureProjections(modelPath, {
      compositeImages,
      viewMetadata: sixViewResults?.results || viewImages
    });

    return projectionResult;
  }

  /**
   * 使用Python PIL/OpenCV合成贴图
   */
  async compositeTextures(data) {
    const scriptPath = path.join(this.scriptsDir, 'texture_composite.py');
    const dataFile = path.join(this.tempDir, `composite_data_${Date.now()}.json`);
    const outputDir = path.join(this.tempDir, `composite_${Date.now()}`);

    await fs.ensureDir(outputDir);
    await fs.writeJson(dataFile, { ...data, outputDir });

    return new Promise((resolve, reject) => {
      const python = spawn('python', [scriptPath, dataFile]);

      let stdout = '';
      let stderr = '';

      python.stdout.on('data', (data) => {
        stdout += data.toString();
        console.log('[Python Composite]', data.toString().trim());
      });

      python.stderr.on('data', (data) => {
        stderr += data.toString();
        console.error('[Python Composite Error]', data.toString().trim());
      });

      python.on('close', async (code) => {
        if (code === 0) {
          try {
            const results = await fs.readJson(path.join(outputDir, 'results.json'));
            resolve(results);
          } catch (error) {
            reject(new Error(`Failed to read composite results: ${error.message}`));
          }
        } else {
          reject(new Error(`Python composite failed with code ${code}: ${stderr}`));
        }

        // 清理临时文件
        await fs.remove(dataFile).catch(() => {});
      });

      python.on('error', (error) => {
        reject(new Error(`Failed to start Python: ${error.message}`));
      });
    });
  }

  /**
   * 清理临时文件
   */
  async cleanup(outputDir) {
    if (outputDir && await fs.pathExists(outputDir)) {
      await fs.remove(outputDir);
    }
  }

  /**
   * 获取系统信息
   */
  async getSystemInfo() {
    const blenderInfo = await this.checkBlenderAvailable();

    return {
      blender: blenderInfo,
      python: process.version,
      tempDir: this.tempDir,
      scriptsDir: this.scriptsDir
    };
  }
}

export default new BlenderService();