import React from 'react';
import { Layout } from 'antd';
import TopNavigationBar from './components/TopNavigationBar';
import FileUploadSection from './components/FileUploadSection';
import ModelTreeSection from './components/ModelTreeSection';
import UVEditorSection from './components/UVEditorSection';
import MaskEditorSection from './components/MaskEditorSection';
import TextureManagerSection from './components/TextureManagerSection';
import './style.less';

const { Header, Content } = Layout;

/**
 * 左侧操作面板
 * 老王我写的工具面板，功能齐全
 */
const LeftPanel: React.FC = () => {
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
          
          {/* UV贴图编辑器 */}
          <UVEditorSection />
          
          {/* 蒙版编辑工具 */}
          <MaskEditorSection />
          
          {/* 贴图管理面板 */}
          <TextureManagerSection />
        </div>
      </Content>
    </Layout>
  );
};

export default LeftPanel;