import React from 'react';
import { Empty } from 'antd';
import { useSelector } from 'react-redux';
import { RootState } from '@store';

/**
 * 3D场景查看器
 * 老王我写的3D显示组件，暂时用占位内容
 */
const Scene3DViewer: React.FC = () => {
  const { modelId, loading } = useSelector((state: RootState) => state.model);

  if (loading) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#1a1a1a',
        color: '#ffffff'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🎨</div>
          <div>老王我正在加载3D模型...</div>
        </div>
      </div>
    );
  }

  if (!modelId) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#1a1a1a'
      }}>
        <Empty
          description="暂无3D模型"
          style={{ color: '#cccccc' }}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        >
          <div style={{ color: '#cccccc', marginTop: '16px' }}>
            请在左侧面板上传GLB格式的3D模型文件
          </div>
        </Empty>
      </div>
    );
  }

  return (
    <div style={{
      width: '100%',
      height: '100%',
      background: '#1a1a1a',
      position: 'relative',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center'
    }}>
      {/* TODO: 这里将集成Three.js场景 */}
      <div style={{
        color: '#1890ff',
        textAlign: 'center',
        fontSize: '18px'
      }}>
        <div style={{ fontSize: '64px', marginBottom: '20px' }}>🎭</div>
        <div>3D模型已加载</div>
        <div style={{ fontSize: '14px', color: '#cccccc', marginTop: '8px' }}>
          Three.js 3D渲染引擎即将接入
        </div>
      </div>
    </div>
  );
};

export default Scene3DViewer;