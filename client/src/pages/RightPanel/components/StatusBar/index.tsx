import React from 'react';
import { Space, Typography, Badge } from 'antd';
import { useSelector } from 'react-redux';
import { RootState } from '@store';

const { Text } = Typography;

/**
 * 状态栏组件
 * 老王我写的信息显示栏
 */
const StatusBar: React.FC = () => {
  const { triangleCount, vertexCount, selectedNodeId } = useSelector((state: RootState) => state.model);
  const { regions } = useSelector((state: RootState) => state.mask);
  const { uploadedTextures } = useSelector((state: RootState) => state.texture);

  const formatNumber = (num: number) => {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  };

  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'space-between', 
      alignItems: 'center',
      width: '100%'
    }}>
      {/* 左侧信息 */}
      <Space size="large">
        <Space size="small">
          <Badge color="#52c41a" />
          <Text style={{ color: '#cccccc', fontSize: '12px' }}>
            渲染: 60fps
          </Text>
        </Space>
        
        <Text style={{ color: '#cccccc', fontSize: '12px' }}>
          📐 多边形: {formatNumber(triangleCount)}
        </Text>
        
        <Text style={{ color: '#cccccc', fontSize: '12px' }}>
          📍 顶点: {formatNumber(vertexCount)}
        </Text>
        
        <Text style={{ color: '#cccccc', fontSize: '12px' }}>
          🎭 蒙版: {regions.length}个
        </Text>
        
        <Text style={{ color: '#cccccc', fontSize: '12px' }}>
          🖼️ 贴图: {uploadedTextures.length}个
        </Text>
      </Space>

      {/* 右侧信息 */}
      <Space size="large">
        {selectedNodeId && (
          <Text style={{ color: '#1890ff', fontSize: '12px' }}>
            已选中节点: {selectedNodeId}
          </Text>
        )}
        
        <Text style={{ color: '#cccccc', fontSize: '12px' }}>
          📍 鼠标: X:0 Y:0
        </Text>
        
        <Text style={{ color: '#666666', fontSize: '12px' }}>
          老王版本 v1.0.0
        </Text>
      </Space>
    </div>
  );
};

export default StatusBar;