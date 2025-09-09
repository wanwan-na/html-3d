import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { ConfigProvider, theme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import App from './App';
import { store } from '@store';
import '@styles/global.less';

// 艹！老王我的应用入口
console.log(`
  ╔══════════════════════════════════════════════════════════════╗
  ║                 🎨 3D贴图编辑器前端启动                      ║
  ║                                                              ║
  ║  React版本: ${React.version}                                  ║
  ║  构建时间: ${__BUILD_TIME__}                                   ║
  ║  应用版本: ${__APP_VERSION__}                                  ║
  ║                                                              ║
  ║  老王暴躁技术流 - 前端代码写得飞起！                          ║
  ╚══════════════════════════════════════════════════════════════╝
`);

// Ant Design 主题配置
const themeConfig = {
  token: {
    // 颜色主题
    colorPrimary: '#1890ff',
    colorSuccess: '#52c41a',
    colorWarning: '#faad14',
    colorError: '#ff4d4f',
    colorInfo: '#1890ff',
    
    // 背景色
    colorBgContainer: '#3c3c3c',
    colorBgElevated: '#404040',
    colorBgLayout: '#2b2b2b',
    
    // 边框和分割线
    colorBorder: '#555555',
    colorSplit: '#404040',
    
    // 文字颜色
    colorText: '#ffffff',
    colorTextSecondary: '#cccccc',
    colorTextTertiary: '#999999',
    
    // 字体
    fontSize: 14,
    fontSizeHeading1: 24,
    fontSizeHeading2: 20,
    fontSizeHeading3: 18,
    
    // 圆角
    borderRadius: 8,
    borderRadiusLG: 12,
    borderRadiusSM: 6
  },
  components: {
    Layout: {
      bodyBg: '#2b2b2b',
      headerBg: '#2b2b2b',
      siderBg: '#3c3c3c'
    },
    Button: {
      primaryShadow: '0 2px 8px rgba(24, 144, 255, 0.3)'
    },
    Menu: {
      darkItemBg: 'transparent',
      darkItemSelectedBg: '#1890ff',
      darkItemHoverBg: '#404040'
    }
  },
  // 使用暗色主题算法
  algorithm: theme.darkAlgorithm
};

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <ConfigProvider 
        locale={zhCN} 
        theme={themeConfig}
      >
        <App />
      </ConfigProvider>
    </Provider>
  </React.StrictMode>
);

// 全局错误处理
window.addEventListener('error', (event) => {
  console.error('艹！全局错误:', event.error);
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('艹！未处理的Promise错误:', event.reason);
});

// 性能监控（开发环境）
if (import.meta.env.DEV) {
  // 监听页面性能
  window.addEventListener('load', () => {
    const timing = performance.timing;
    const loadTime = timing.loadEventEnd - timing.navigationStart;
    console.log(`📊 页面加载耗时: ${loadTime}ms`);
  });
}