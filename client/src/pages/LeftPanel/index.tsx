import React, { useState } from 'react';
import { Layout, Tabs } from 'antd';
import { AppstoreOutlined, BorderlessTableOutlined, ThunderboltOutlined } from '@ant-design/icons';
import TopNavigationBar from './components/TopNavigationBar';
import FileUploadSection from './components/FileUploadSection';
import ModelTreeSection from './components/ModelTreeSection';
import UVEditorSection from './components/UVEditorSection';
import SixViewEditorSection from './components/SixViewEditorSection';
import BlenderSixViewEditor from '@components/BlenderSixViewEditor';
import './style.less';

const { Header, Content } = Layout;
const { TabPane } = Tabs;

/**
 * 左侧操作面板
 * 支持UV编辑、六视图编辑和Blender高质量渲染
 */
const LeftPanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState('uv');

  return (
    <Layout className="left-panel">
      {/* 顶部导航栏 */}
      <Header className="panel-header">
        <TopNavigationBar />
      </Header>

      {/* 内容区域 */}
      <Content className="panel-content">
        <div className="panel-sections">
          {/* 文件上传区域 */}
          <FileUploadSection />

          {/* 模型层级树 */}
          <ModelTreeSection />

          {/* 编辑器选项卡 */}
          <Tabs
            activeKey={activeTab}
            onChange={setActiveTab}
            className="editor-tabs"
          >
            <TabPane
              tab={
                <span>
                  <BorderlessTableOutlined />
                  UV编辑器
                </span>
              }
              key="uv"
            >
              <UVEditorSection />
            </TabPane>
            <TabPane
              tab={
                <span>
                  <AppstoreOutlined />
                  六视图编辑器
                </span>
              }
              key="sixview"
            >
              <SixViewEditorSection />
            </TabPane>
            <TabPane
              tab={
                <span>
                  <ThunderboltOutlined />
                  Blender渲染
                </span>
              }
              key="blender"
            >
              <BlenderSixViewEditor />
            </TabPane>
          </Tabs>
        </div>
      </Content>
    </Layout>
  );
};

export default LeftPanel;
