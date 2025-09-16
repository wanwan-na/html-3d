import { configureStore } from '@reduxjs/toolkit';
import modelSlice from './slices/modelSlice';
import maskSlice from './slices/maskSlice';
import textureSlice from './slices/textureSlice';
import uiSlice from './slices/uiSlice';
import sixViewSlice from './slices/sixViewSlice';

/**
 * Redux Store配置
 * 老王我写的状态管理中心
 */
export const store = configureStore({
  reducer: {
    model: modelSlice,
    mask: maskSlice,
    texture: textureSlice,
    ui: uiSlice,
    sixView: sixViewSlice
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // 忽略Three.js对象的序列化检查
        ignoredActions: [
          'model/setModelData',
          'model/updateMesh',
          'texture/setTextureData',
          'sixView/setSixViewCaptures'
        ],
        ignoredPaths: [
          'model.meshes',
          'model.materials',
          'texture.textureObjects',
          'sixView.captures'
        ]
      }
    }),
  devTools: import.meta.env.DEV
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;