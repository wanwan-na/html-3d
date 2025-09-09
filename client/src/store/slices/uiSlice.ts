import { createSlice, PayloadAction } from '@reduxjs/toolkit';

/**
 * UI状态接口
 */
interface UIState {
  // 布局状态
  leftPanelWidth: number;
  leftPanelCollapsed: boolean;
  
  // 当前激活的面板
  activePanel: 'file' | 'model' | 'mask' | 'texture' | 'settings';
  
  // 加载状态
  globalLoading: boolean;
  loadingMessage: string;
  
  // 通知消息
  notifications: {
    id: string;
    type: 'success' | 'error' | 'warning' | 'info';
    title: string;
    message: string;
    duration?: number;
    timestamp: string;
  }[];
  
  // 模态框状态
  modals: {
    settingsVisible: boolean;
    helpVisible: boolean;
    aboutVisible: boolean;
  };
  
  // 3D视图设置
  viewport: {
    showGrid: boolean;
    showAxes: boolean;
    showStats: boolean;
    wireframeMode: boolean;
    backgroundColor: string;
  };
  
  // 性能设置
  performance: {
    enableShadows: boolean;
    enableAntialiasing: boolean;
    pixelRatio: number;
    maxFPS: number;
  };
  
  // 用户偏好
  preferences: {
    language: 'zh-CN' | 'en-US';
    theme: 'dark' | 'light';
    autoSave: boolean;
    autoSaveInterval: number; // 分钟
  };
  
  // 快捷键状态
  shortcuts: {
    [key: string]: boolean;
  };
}

/**
 * 初始状态
 */
const initialState: UIState = {
  leftPanelWidth: 350,
  leftPanelCollapsed: false,
  activePanel: 'file',
  globalLoading: false,
  loadingMessage: '',
  notifications: [],
  modals: {
    settingsVisible: false,
    helpVisible: false,
    aboutVisible: false
  },
  viewport: {
    showGrid: true,
    showAxes: true,
    showStats: false,
    wireframeMode: false,
    backgroundColor: '#1a1a1a'
  },
  performance: {
    enableShadows: true,
    enableAntialiasing: true,
    pixelRatio: Math.min(window.devicePixelRatio, 2),
    maxFPS: 60
  },
  preferences: {
    language: 'zh-CN',
    theme: 'dark',
    autoSave: true,
    autoSaveInterval: 5
  },
  shortcuts: {}
};

/**
 * UI状态管理
 * 老王我写的UI状态切片
 */
const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    // 设置左侧面板宽度
    setLeftPanelWidth: (state, action: PayloadAction<number>) => {
      state.leftPanelWidth = Math.max(280, Math.min(500, action.payload));
    },
    
    // 切换左侧面板折叠状态
    toggleLeftPanel: (state) => {
      state.leftPanelCollapsed = !state.leftPanelCollapsed;
    },
    
    // 设置激活的面板
    setActivePanel: (state, action: PayloadAction<UIState['activePanel']>) => {
      state.activePanel = action.payload;
    },
    
    // 设置全局加载状态
    setGlobalLoading: (state, action: PayloadAction<{
      loading: boolean;
      message?: string;
    }>) => {
      state.globalLoading = action.payload.loading;
      state.loadingMessage = action.payload.message || '';
    },
    
    // 添加通知
    addNotification: (state, action: PayloadAction<{
      type: 'success' | 'error' | 'warning' | 'info';
      title: string;
      message: string;
      duration?: number;
    }>) => {
      const notification = {
        id: `notification_${Date.now()}`,
        timestamp: new Date().toISOString(),
        duration: 4500, // 默认4.5秒
        ...action.payload
      };
      
      state.notifications.push(notification);
      
      // 限制通知数量，最多保留10个
      if (state.notifications.length > 10) {
        state.notifications = state.notifications.slice(-10);
      }
    },
    
    // 移除通知
    removeNotification: (state, action: PayloadAction<string>) => {
      state.notifications = state.notifications.filter(n => n.id !== action.payload);
    },
    
    // 清除所有通知
    clearAllNotifications: (state) => {
      state.notifications = [];
    },
    
    // 显示/隐藏模态框
    toggleModal: (state, action: PayloadAction<{
      modal: keyof UIState['modals'];
      visible?: boolean;
    }>) => {
      const { modal, visible } = action.payload;
      if (typeof visible === 'boolean') {
        state.modals[modal] = visible;
      } else {
        state.modals[modal] = !state.modals[modal];
      }
    },
    
    // 更新视口设置
    updateViewportSettings: (state, action: PayloadAction<Partial<UIState['viewport']>>) => {
      Object.assign(state.viewport, action.payload);
    },
    
    // 更新性能设置
    updatePerformanceSettings: (state, action: PayloadAction<Partial<UIState['performance']>>) => {
      Object.assign(state.performance, action.payload);
    },
    
    // 更新用户偏好
    updatePreferences: (state, action: PayloadAction<Partial<UIState['preferences']>>) => {
      Object.assign(state.preferences, action.payload);
    },
    
    // 设置快捷键状态
    setShortcutState: (state, action: PayloadAction<{
      key: string;
      pressed: boolean;
    }>) => {
      const { key, pressed } = action.payload;
      state.shortcuts[key] = pressed;
    },
    
    // 重置UI状态
    resetUI: (state) => {
      Object.assign(state, initialState);
    }
  }
});

export const {
  setLeftPanelWidth,
  toggleLeftPanel,
  setActivePanel,
  setGlobalLoading,
  addNotification,
  removeNotification,
  clearAllNotifications,
  toggleModal,
  updateViewportSettings,
  updatePerformanceSettings,
  updatePreferences,
  setShortcutState,
  resetUI
} = uiSlice.actions;

export default uiSlice.reducer;