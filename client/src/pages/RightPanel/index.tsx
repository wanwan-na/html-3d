import React from 'react';
import { Layout } from 'antd';
import Scene3DViewer from './components/Scene3DViewer';
import ViewportControls from './components/ViewportControls';
import StatusBar from './components/StatusBar';
import './style.less';

const { Content, Footer } = Layout;

/**
 * 右侧3D预览面板
 * 老王我写的3D显示区域
 */
const RightPanel: React.FC = () => {
  return (
    <Layout className="right-panel">
      {/* 主要3D显示区域 */}
      <Content className="scene-content">
        <Scene3DViewer />
        <ViewportControls />
      </Content>

      {/* 底部状态栏 */}
      <Footer className="status-footer">
        <StatusBar />
      </Footer>
    </Layout>
  );
};

export default RightPanel;