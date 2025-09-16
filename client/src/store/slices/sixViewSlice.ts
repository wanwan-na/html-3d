import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { ViewCapture } from '@utils/sixViewRenderer';

export interface ViewMask {
  id: string;
  points: { x: number; y: number }[];
  type: 'rectangle' | 'circle' | 'freehand';
  bounds?: {
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
  };
}

export interface ViewTexture {
  id: string;
  maskId: string; // 关联的蒙版ID
  imageUrl: string;
  x: number; // 相对于蒙版中心的位置
  y: number;
  scale: number;
  rotation: number;
}

export interface SixViewState {
  captures: ViewCapture[];
  selectedView: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | null;
  viewMasks: {
    front: ViewMask[];
    back: ViewMask[];
    left: ViewMask[];
    right: ViewMask[];
    top: ViewMask[];
    bottom: ViewMask[];
  };
  viewTextures: {
    front: ViewTexture[];
    back: ViewTexture[];
    left: ViewTexture[];
    right: ViewTexture[];
    top: ViewTexture[];
    bottom: ViewTexture[];
  };
  isCapturing: boolean;
  error: string | null;
}

const initialState: SixViewState = {
  captures: [],
  selectedView: null,
  viewMasks: {
    front: [],
    back: [],
    left: [],
    right: [],
    top: [],
    bottom: []
  },
  viewTextures: {
    front: [],
    back: [],
    left: [],
    right: [],
    top: [],
    bottom: []
  },
  isCapturing: false,
  error: null
};

const sixViewSlice = createSlice({
  name: 'sixView',
  initialState,
  reducers: {
    setSixViewCaptures: (state, action: PayloadAction<ViewCapture[]>) => {
      state.captures = action.payload;
      state.error = null;
    },

    setSelectedView: (state, action: PayloadAction<'front' | 'back' | 'left' | 'right' | 'top' | 'bottom' | null>) => {
      state.selectedView = action.payload;
    },

    updateViewMask: (state, action: PayloadAction<{
      view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
      mask: ViewMask;
    }>) => {
      const { view, mask } = action.payload;
      state.viewMasks[view].push(mask);
    },

    removeViewMask: (state, action: PayloadAction<{
      view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
      maskId: string;
    }>) => {
      const { view, maskId } = action.payload;
      state.viewMasks[view] = state.viewMasks[view].filter(m => m.id !== maskId);
    },

    clearViewMasks: (state, action: PayloadAction<'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'>) => {
      state.viewMasks[action.payload] = [];
    },

    clearAllViewMasks: (state) => {
      state.viewMasks = {
        front: [],
        back: [],
        left: [],
        right: [],
        top: [],
        bottom: []
      };
    },

    updateViewTexture: (state, action: PayloadAction<{
      view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
      texture: ViewTexture;
    }>) => {
      const { view, texture } = action.payload;
      const existingIndex = state.viewTextures[view].findIndex(t => t.id === texture.id);

      if (existingIndex !== -1) {
        state.viewTextures[view][existingIndex] = texture;
      } else {
        state.viewTextures[view].push(texture);
      }
    },

    removeViewTexture: (state, action: PayloadAction<{
      view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
      textureId: string;
    }>) => {
      const { view, textureId } = action.payload;
      state.viewTextures[view] = state.viewTextures[view].filter(t => t.id !== textureId);
    },

    clearViewTextures: (state, action: PayloadAction<'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'>) => {
      state.viewTextures[action.payload] = [];
    },

    setCapturing: (state, action: PayloadAction<boolean>) => {
      state.isCapturing = action.payload;
    },

    setError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },

    resetSixView: () => initialState
  }
});

export const {
  setSixViewCaptures,
  setSelectedView,
  updateViewMask,
  removeViewMask,
  clearViewMasks,
  clearAllViewMasks,
  updateViewTexture,
  removeViewTexture,
  clearViewTextures,
  setCapturing,
  setError,
  resetSixView
} = sixViewSlice.actions;

export default sixViewSlice.reducer;