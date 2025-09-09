import { createSlice, PayloadAction } from '@reduxjs/toolkit';

/**
 * 蒙版区域接口
 */
interface MaskRegion {
  id: string;
  name: string;
  meshId: string;
  type: 'rectangle' | 'circle' | 'freehand';
  coordinates: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  uvMapping: {
    u1: number;
    v1: number;
    u2: number;
    v2: number;
  };
  color: string;
  visible: boolean;
  selected: boolean;
  createdAt: string;
}

/**
 * 蒙版工具类型
 */
type MaskTool = 'rectangle' | 'circle' | 'freehand' | 'select';

interface MaskState {
  // 蒙版区域列表
  regions: MaskRegion[];
  
  // 当前选中的蒙版ID
  activeRegionId: string | null;
  
  // 当前使用的工具
  currentTool: MaskTool;
  
  // 编辑模式
  isEditing: boolean;
  
  // 显示设置
  showAllMasks: boolean;
  maskOpacity: number;
  
  // 创建中的蒙版（临时状态）
  creatingMask: Partial<MaskRegion> | null;
}

/**
 * 初始状态
 */
const initialState: MaskState = {
  regions: [],
  activeRegionId: null,
  currentTool: 'rectangle',
  isEditing: false,
  showAllMasks: true,
  maskOpacity: 0.6,
  creatingMask: null
};

/**
 * 蒙版颜色池
 */
const MASK_COLORS = [
  'rgba(255, 120, 117, 0.6)', // 红色
  'rgba(64, 169, 255, 0.6)',  // 蓝色
  'rgba(135, 208, 104, 0.6)', // 绿色
  'rgba(255, 197, 61, 0.6)',  // 黄色
  'rgba(217, 128, 250, 0.6)'  // 紫色
];

/**
 * 蒙版状态管理
 * 老王我写的蒙版编辑状态切片
 */
const maskSlice = createSlice({
  name: 'mask',
  initialState,
  reducers: {
    // 设置当前工具
    setCurrentTool: (state, action: PayloadAction<MaskTool>) => {
      state.currentTool = action.payload;
      state.creatingMask = null;
    },
    
    // 开始创建蒙版
    startCreatingMask: (state, action: PayloadAction<{
      meshId: string;
      x: number;
      y: number;
    }>) => {
      const { meshId, x, y } = action.payload;
      const colorIndex = state.regions.length % MASK_COLORS.length;
      
      state.creatingMask = {
        id: `mask_${Date.now()}`,
        name: `蒙版_${state.regions.length + 1}`,
        meshId,
        type: state.currentTool === 'select' ? 'rectangle' : state.currentTool,
        coordinates: { x, y, width: 0, height: 0 },
        color: MASK_COLORS[colorIndex],
        visible: true,
        selected: false,
        createdAt: new Date().toISOString()
      };
      state.isEditing = true;
    },
    
    // 更新创建中的蒙版
    updateCreatingMask: (state, action: PayloadAction<{
      width: number;
      height: number;
    }>) => {
      if (state.creatingMask) {
        state.creatingMask.coordinates = {
          ...state.creatingMask.coordinates!,
          ...action.payload
        };
      }
    },
    
    // 完成蒙版创建
    finishCreatingMask: (state, action: PayloadAction<{
      uvMapping: {
        u1: number;
        v1: number;
        u2: number;
        v2: number;
      };
    }>) => {
      if (state.creatingMask) {
        const newMask: MaskRegion = {
          ...state.creatingMask as MaskRegion,
          uvMapping: action.payload.uvMapping
        };
        
        state.regions.push(newMask);
        state.activeRegionId = newMask.id;
        state.creatingMask = null;
        state.isEditing = false;
      }
    },
    
    // 取消蒙版创建
    cancelCreatingMask: (state) => {
      state.creatingMask = null;
      state.isEditing = false;
    },
    
    // 选中蒙版
    selectMask: (state, action: PayloadAction<string | null>) => {
      // 取消所有蒙版的选中状态
      state.regions.forEach(region => {
        region.selected = false;
      });
      
      // 选中指定蒙版
      if (action.payload) {
        const region = state.regions.find(r => r.id === action.payload);
        if (region) {
          region.selected = true;
          state.activeRegionId = action.payload;
        }
      } else {
        state.activeRegionId = null;
      }
    },
    
    // 更新蒙版区域
    updateMaskRegion: (state, action: PayloadAction<{
      id: string;
      updates: Partial<MaskRegion>;
    }>) => {
      const { id, updates } = action.payload;
      const region = state.regions.find(r => r.id === id);
      if (region) {
        Object.assign(region, updates);
      }
    },
    
    // 删除蒙版
    deleteMask: (state, action: PayloadAction<string>) => {
      const maskId = action.payload;
      state.regions = state.regions.filter(r => r.id !== maskId);
      if (state.activeRegionId === maskId) {
        state.activeRegionId = null;
      }
    },
    
    // 切换蒙版可见性
    toggleMaskVisibility: (state, action: PayloadAction<string>) => {
      const region = state.regions.find(r => r.id === action.payload);
      if (region) {
        region.visible = !region.visible;
      }
    },
    
    // 切换所有蒙版显示
    toggleAllMasks: (state) => {
      state.showAllMasks = !state.showAllMasks;
    },
    
    // 设置蒙版透明度
    setMaskOpacity: (state, action: PayloadAction<number>) => {
      state.maskOpacity = Math.max(0.1, Math.min(1, action.payload));
    },
    
    // 清除所有蒙版
    clearAllMasks: (state) => {
      state.regions = [];
      state.activeRegionId = null;
      state.creatingMask = null;
      state.isEditing = false;
    }
  }
});

export const {
  setCurrentTool,
  startCreatingMask,
  updateCreatingMask,
  finishCreatingMask,
  cancelCreatingMask,
  selectMask,
  updateMaskRegion,
  deleteMask,
  toggleMaskVisibility,
  toggleAllMasks,
  setMaskOpacity,
  clearAllMasks
} = maskSlice.actions;

export default maskSlice.reducer;