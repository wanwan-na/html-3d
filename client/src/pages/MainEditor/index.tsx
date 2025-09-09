import React from 'react';
import { Layout, Spin } from 'antd';
import { useSelector } from 'react-redux';
import { RootState } from '@store';
import LeftPanel from '@pages/LeftPanel';
import RightPanel from '@pages/RightPanel';
import './style.less';

const { Sider, Content } = Layout;

/**
 * 主编辑器组件
 * 老王我写的核心编辑界面
 */
const MainEditor: React.FC = () => {
  const { 
    leftPanelWidth, 
    leftPanelCollapsed, 
    globalLoading, 
    loadingMessage 
  } = useSelector((state: RootState) => state.ui);

  return (
    <div className="main-editor">
      <Spin 
        spinning={globalLoading} 
        tip={loadingMessage || '老王我正在处理中...'}
        size="large"
      >
        <Layout className="editor-layout">
          {/* 左侧操作面板 */}
          <Sider
            width={leftPanelWidth}
            collapsed={leftPanelCollapsed}
            collapsedWidth={60}
            className="left-sider"
            theme="dark"
            style={{
              background: '#3c3c3c',
              borderRight: '1px solid #555555'
            }}
          >
            <LeftPanel />
          </Sider>

          {/* 右侧3D预览区域 */}
          <Content className="main-content">
            <RightPanel />
          </Content>
        </Layout>
      </Spin>
    </div>
  );
};

export default MainEditor;