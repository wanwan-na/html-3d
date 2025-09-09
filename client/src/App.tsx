import React from 'react';
import { Layout } from 'antd';
import MainEditor from '@pages/MainEditor';
import ErrorBoundary from '@components/ErrorBoundary';

const { Content } = Layout;

/**
 * 主应用组件
 * 老王我写的应用主入口，简洁明了
 */
const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <Layout className="app-layout">
        <Content className="app-content">
          <MainEditor />
        </Content>
      </Layout>
    </ErrorBoundary>
  );
};

export default App;