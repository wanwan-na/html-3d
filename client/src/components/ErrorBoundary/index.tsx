import React, { Component, ReactNode } from 'react';
import { Result, Button } from 'antd';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: any;
}

/**
 * 错误边界组件
 * 老王我写的错误捕获组件，避免应用崩溃
 */
class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { 
      hasError: false, 
      error: null, 
      errorInfo: null 
    };
  }

  static getDerivedStateFromError(error: Error): State {
    return { 
      hasError: true, 
      error, 
      errorInfo: null 
    };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error('艹！组件错误边界捕获到错误:', error);
    console.error('错误详情:', errorInfo);
    
    this.setState({
      error,
      errorInfo
    });

    // TODO: 发送错误报告到监控系统
    // reportErrorToService(error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ 
          height: '100vh', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center',
          background: '#2b2b2b'
        }}>
          <Result
            status="error"
            title="艹！应用崩溃了"
            subTitle="老王我写的代码出了点问题，正在紧急修复中..."
            extra={[
              <Button type="primary" key="reload" onClick={this.handleReload}>
                重新加载
              </Button>,
              <Button key="home" onClick={this.handleGoHome}>
                返回首页
              </Button>
            ]}
          >
            {import.meta.env.DEV && (
              <div style={{ 
                textAlign: 'left', 
                maxWidth: '600px', 
                margin: '20px auto',
                padding: '16px',
                background: '#3c3c3c',
                borderRadius: '8px',
                fontSize: '12px',
                color: '#ff6b6b'
              }}>
                <h4>开发环境错误详情:</h4>
                <pre>{this.state.error && this.state.error.toString()}</pre>
                {this.state.errorInfo && (
                  <details style={{ whiteSpace: 'pre-wrap', marginTop: '10px' }}>
                    <summary>组件堆栈信息</summary>
                    {this.state.errorInfo.componentStack}
                  </details>
                )}
              </div>
            )}
          </Result>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;