import { createSlice, PayloadAction } from '@reduxjs/toolkit';

/**
 * 贴图文件接口
 */
interface TextureFile {
  id: string;
  name: string;
  originalName: string;
  filename: string;
  size: number;
  formattedSize: string;
  mimetype: string;
  uploadTime: string;
  url: string;
  thumbnailUrl?: string;
  
  // 图片信息
  width: number;
  height: number;
  format: string;
  hasAlpha: boolean;
  channels: number;
}

/**
 * 应用的贴图
 */
interface AppliedTexture {
  id: string;
  textureId: string;
  maskId: string;
  nodeId?: string;
  meshId?: string;
  primitiveIndex?: number;
  position: {
    x: number;
    y: number;
    maskRelativeX?: number;  // 蒙版相对坐标X (-1到1)
    maskRelativeY?: number;  // 蒙版相对坐标Y (-1到1)
  };
  scale: number;
  rotation: number;
  opacity: number;
  blendMode: 'normal' | 'multiply' | 'overlay' | 'screen';
  // UV映射信息
  uvMapping?: {
    u1: number;
    v1: number;
    u2: number;
    v2: number;
  };
  appliedAt: string;
}

interface TextureState {
  // 上传的贴图文件列表
  uploadedTextures: TextureFile[];
  
  // 当前选中的贴图ID
  activeTextureId: string | null;
  
  // 应用的贴图列表
  appliedTextures: AppliedTexture[];
  
  // 贴图调整参数
  textureSettings: {
    scale: number;
    rotation: number;
    opacity: number;
    blendMode: 'normal' | 'multiply' | 'overlay' | 'screen';
  };
  
  // 上传状态
  uploading: boolean;
  uploadProgress: number;
  uploadError: string | null;
  
  // 预览模式
  previewMode: boolean;
}

/**
 * 初始状态
 */
const initialState: TextureState = {
  uploadedTextures: [],
  activeTextureId: null,
  appliedTextures: [],
  textureSettings: {
    scale: 1.0,
    rotation: 0,
    opacity: 1.0,
    blendMode: 'normal'
  },
  uploading: false,
  uploadProgress: 0,
  uploadError: null,
  previewMode: false
};

/**
 * 贴图状态管理
 * 老王我写的贴图管理状态切片
 */
const textureSlice = createSlice({
  name: 'texture',
  initialState,
  reducers: {
    // 设置上传状态
    setUploading: (state, action: PayloadAction<boolean>) => {
      state.uploading = action.payload;
      if (action.payload) {
        state.uploadError = null;
        state.uploadProgress = 0;
      }
    },
    
    // 设置上传进度
    setUploadProgress: (state, action: PayloadAction<number>) => {
      state.uploadProgress = Math.max(0, Math.min(100, action.payload));
    },
    
    // 设置上传错误
    setUploadError: (state, action: PayloadAction<string>) => {
      state.uploadError = action.payload;
      state.uploading = false;
    },
    
    // 添加上传的贴图
    addUploadedTexture: (state, action: PayloadAction<TextureFile>) => {
      const texture = action.payload;
      
      // 检查是否已存在相同ID的贴图
      const existingIndex = state.uploadedTextures.findIndex(t => t.id === texture.id);
      if (existingIndex >= 0) {
        // 更新现有贴图
        state.uploadedTextures[existingIndex] = texture;
      } else {
        // 添加新贴图
        state.uploadedTextures.push(texture);
      }
      
      state.uploading = false;
      state.uploadProgress = 100;
      state.uploadError = null;
    },
    
    // 删除上传的贴图
    removeUploadedTexture: (state, action: PayloadAction<string>) => {
      const textureId = action.payload;
      
      // 删除贴图文件
      state.uploadedTextures = state.uploadedTextures.filter(t => t.id !== textureId);
      
      // 删除相关的应用贴图
      state.appliedTextures = state.appliedTextures.filter(at => at.textureId !== textureId);
      
      // 如果删除的是当前选中贴图，取消选中
      if (state.activeTextureId === textureId) {
        state.activeTextureId = null;
      }
    },
    
    // 选中贴图
    selectTexture: (state, action: PayloadAction<string | null>) => {
      state.activeTextureId = action.payload;
    },
    
    // 应用贴图到蒙版
    applyTextureToMask: (state, action: PayloadAction<{
      textureId: string;
      maskId: string;
      nodeId?: string;
      meshId?: string;
      primitiveIndex?: number;
      transform?: {
        position: { 
          x: number; 
          y: number;
          maskRelativeX?: number;
          maskRelativeY?: number;
        };
        scale: number;
        rotation: number;
      };
      uvMapping?: {
        u1: number;
        v1: number;
        u2: number;
        v2: number;
      };
      position?: { x: number; y: number }; // 兼容旧API
    }>) => {
      const { 
        textureId, 
        maskId, 
        nodeId,
        meshId,
        primitiveIndex,
        transform,
        uvMapping,
        position = { x: 0, y: 0 } 
      } = action.payload;
      
      // 检查是否已经有这个组合
      const existingIndex = state.appliedTextures.findIndex(
        at => at.textureId === textureId && at.maskId === maskId
      );
      
      const appliedTexture: AppliedTexture = {
        id: `applied_${textureId}_${maskId}_${Date.now()}`,
        textureId,
        maskId,
        nodeId,
        meshId,
        primitiveIndex,
        // 优先使用transform参数，如果没有则使用旧的position和全局设置
        position: transform?.position || position,
        scale: transform?.scale || state.textureSettings.scale,
        rotation: transform?.rotation || state.textureSettings.rotation,
        opacity: state.textureSettings.opacity,
        blendMode: state.textureSettings.blendMode,
        uvMapping,
        appliedAt: new Date().toISOString()
      };
      
      if (existingIndex >= 0) {
        // 更新现有应用贴图
        state.appliedTextures[existingIndex] = appliedTexture;
      } else {
        // 添加新的应用贴图
        state.appliedTextures.push(appliedTexture);
      }
    },
    
    // 移除应用的贴图
    removeAppliedTexture: (state, action: PayloadAction<string>) => {
      const appliedTextureId = action.payload;
      state.appliedTextures = state.appliedTextures.filter(at => at.id !== appliedTextureId);
    },
    
    // 更新应用贴图的属性
    updateAppliedTexture: (state, action: PayloadAction<{
      id: string;
      updates: Partial<AppliedTexture>;
    }>) => {
      const { id, updates } = action.payload;
      const appliedTexture = state.appliedTextures.find(at => at.id === id);
      if (appliedTexture) {
        Object.assign(appliedTexture, updates);
      }
    },
    
    // 更新贴图设置
    updateTextureSettings: (state, action: PayloadAction<Partial<typeof initialState.textureSettings>>) => {
      Object.assign(state.textureSettings, action.payload);
    },
    
    // 切换预览模式
    togglePreviewMode: (state) => {
      state.previewMode = !state.previewMode;
    },
    
    // 清除所有贴图数据
    clearAllTextures: (state) => {
      state.uploadedTextures = [];
      state.appliedTextures = [];
      state.activeTextureId = null;
      state.uploading = false;
      state.uploadProgress = 0;
      state.uploadError = null;
    }
  }
});

export const {
  setUploading,
  setUploadProgress,
  setUploadError,
  addUploadedTexture,
  removeUploadedTexture,
  selectTexture,
  applyTextureToMask,
  removeAppliedTexture,
  updateAppliedTexture,
  updateTextureSettings,
  togglePreviewMode,
  clearAllTextures
} = textureSlice.actions;

export default textureSlice.reducer;