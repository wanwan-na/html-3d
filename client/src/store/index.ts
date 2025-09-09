import { configureStore } from '@reduxjs/toolkit';
import modelSlice from './slices/modelSlice';
import maskSlice from './slices/maskSlice';
import textureSlice from './slices/textureSlice';
import uiSlice from './slices/uiSlice';

/**
 * Redux Store配置
 * 老王我写的状态管理中心
 */
export const store = configureStore({
  reducer: {
    model: modelSlice,
    mask: maskSlice,
    texture: textureSlice,
    ui: uiSlice
  },
  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: {
        // 忽略Three.js对象的序列化检查
        ignoredActions: [
          'model/setModelData',
          'model/updateMesh',
          'texture/setTextureData'
        ],
        ignoredPaths: [
          'model.meshes',
          'model.materials',
          'texture.textureObjects'
        ]
      }
    }),
  devTools: import.meta.env.DEV
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;