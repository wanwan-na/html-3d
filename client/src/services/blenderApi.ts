import axios from 'axios';

const API_BASE_URL = '/api/blender';

export interface BlenderSystemInfo {
  blender: {
    available: boolean;
    version: string | null;
  };
  python: string;
  tempDir: string;
  scriptsDir: string;
}

export interface SixViewOptions {
  resolution?: number;
  samples?: number;
  format?: 'png' | 'jpg' | 'tiff';
  transparent?: boolean;
  lighting?: 'studio' | 'natural' | 'minimal';
}

export interface SixViewResult {
  views: {
    [key: string]: {
      imagePath: string;
      imageUrl: string;
      size: number;
      metadata: any;
    };
  };
  metadata: {
    renderTime: number;
    boundingBox: any;
    vertexCount: number;
    faceCount: number;
  };
  outputDir: string;
}

export interface CompositeTextureData {
  viewImages: any;
  maskImages: { [key: string]: any[] };
  textureImages: { [key: string]: any[] };
  transforms: { [key: string]: any };
  enhancements?: { [key: string]: any };
}

export interface ProjectionResult {
  outputPath: string;
  downloadUrl: string;
  metadata: any;
}

class BlenderApiService {
  /**
   * 检查Blender系统状态
   */
  async getSystemInfo(): Promise<BlenderSystemInfo> {
    const response = await axios.get(`${API_BASE_URL}/status`);
    return response.data.data;
  }

  /**
   * 生成六视图
   * @param modelFile 3D模型文件
   * @param options 渲染选项
   */
  async generateSixViews(
    modelFile: File,
    options: SixViewOptions = {}
  ): Promise<SixViewResult> {
    const formData = new FormData();
    formData.append('model', modelFile);

    // 添加选项参数
    if (options.resolution) formData.append('resolution', options.resolution.toString());
    if (options.samples) formData.append('samples', options.samples.toString());
    if (options.format) formData.append('format', options.format);
    if (options.transparent !== undefined) formData.append('transparent', options.transparent.toString());
    if (options.lighting) formData.append('lighting', options.lighting);

    const response = await axios.post(`${API_BASE_URL}/six-views`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data.data;
  }

  /**
   * 合成贴图
   * @param data 合成数据
   * @param maskFiles 蒙版文件数组
   * @param textureFiles 贴图文件数组
   */
  async compositeTextures(
    data: CompositeTextureData,
    maskFiles: File[] = [],
    textureFiles: File[] = []
  ): Promise<any> {
    const formData = new FormData();

    // 添加JSON数据
    formData.append('viewImages', JSON.stringify(data.viewImages));
    formData.append('transforms', JSON.stringify(data.transforms));
    if (data.enhancements) {
      formData.append('enhancements', JSON.stringify(data.enhancements));
    }

    // 添加蒙版文件
    maskFiles.forEach((file, index) => {
      formData.append('maskImages', file);
    });

    // 添加贴图文件
    textureFiles.forEach((file, index) => {
      formData.append('textureImages', file);
    });

    const response = await axios.post(`${API_BASE_URL}/composite-textures`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data.data;
  }

  /**
   * 应用投影到3D模型
   * @param modelFile 3D模型文件
   * @param projections 投影数据
   */
  async applyProjections(
    modelFile: File,
    projections: any
  ): Promise<ProjectionResult> {
    const formData = new FormData();
    formData.append('model', modelFile);
    formData.append('projections', JSON.stringify(projections));

    const response = await axios.post(`${API_BASE_URL}/apply-projections`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data.data;
  }

  /**
   * 完整六视图贴图处理流程
   * @param modelFile 3D模型文件
   * @param data 贴图数据
   * @param maskFiles 蒙版文件
   * @param textureFiles 贴图文件
   * @param renderOptions 渲染选项
   */
  async processSixViewTextures(
    modelFile: File,
    data: CompositeTextureData,
    maskFiles: File[] = [],
    textureFiles: File[] = [],
    renderOptions: SixViewOptions = {}
  ): Promise<any> {
    const formData = new FormData();

    // 添加模型文件
    formData.append('model', modelFile);

    // 添加蒙版文件
    maskFiles.forEach((file) => {
      formData.append('maskImages', file);
    });

    // 添加贴图文件
    textureFiles.forEach((file) => {
      formData.append('textureImages', file);
    });

    // 添加配置数据
    formData.append('renderOptions', JSON.stringify(renderOptions));
    formData.append('transforms', JSON.stringify(data.transforms));
    if (data.enhancements) {
      formData.append('enhancements', JSON.stringify(data.enhancements));
    }

    const response = await axios.post(`${API_BASE_URL}/process-six-view-textures`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    return response.data.data;
  }

  /**
   * 清理临时文件
   * @param tempId 临时文件夹ID
   */
  async cleanupTemp(tempId: string): Promise<void> {
    await axios.delete(`${API_BASE_URL}/cleanup/${tempId}`);
  }

  /**
   * 下载处理后的文件
   * @param downloadUrl 下载URL
   * @param filename 文件名
   */
  async downloadFile(downloadUrl: string, filename: string): Promise<void> {
    const response = await axios.get(downloadUrl, {
      responseType: 'blob',
    });

    // 创建下载链接
    const url = window.URL.createObjectURL(new Blob([response.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  }

  /**
   * 检查Blender是否可用
   */
  async checkBlenderAvailability(): Promise<boolean> {
    try {
      const systemInfo = await this.getSystemInfo();
      return systemInfo.blender.available;
    } catch (error) {
      console.error('检查Blender可用性失败:', error);
      return false;
    }
  }

  /**
   * 获取支持的文件格式
   */
  getSupportedFormats() {
    return {
      model: ['.glb', '.gltf', '.obj', '.fbx'],
      texture: ['.png', '.jpg', '.jpeg', '.tiff'],
      mask: ['.png', '.jpg', '.jpeg']
    };
  }

  /**
   * 验证文件格式
   */
  validateFileFormat(file: File, type: 'model' | 'texture' | 'mask'): boolean {
    const supportedFormats = this.getSupportedFormats();
    const fileExtension = '.' + file.name.split('.').pop()?.toLowerCase();

    return supportedFormats[type].includes(fileExtension);
  }
}

// 创建单例实例
export const blenderApi = new BlenderApiService();
export default blenderApi;