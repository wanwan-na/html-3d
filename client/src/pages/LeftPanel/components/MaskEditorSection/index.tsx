import React from 'react';
import { Card, Space, Button, Typography, List, Tag } from 'antd';
import { 
  BorderOutlined, 
  RadiusSettingOutlined,
  EditOutlined,
  PlusOutlined,
  DeleteOutlined,
  ClearOutlined
} from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { setCurrentTool, selectMask, deleteMask, clearAllMasks } from '@store/slices/maskSlice';

const { Text } = Typography;

/**
 * 蒙版编辑工具
 * 老王我写的蒙版管理组件
 */
const MaskEditorSection: React.FC = () => {
  const dispatch = useDispatch();
  const { regions, activeRegionId, currentTool, isEditing } = useSelector((state: RootState) => state.mask);

  const tools = [
    { key: 'rectangle', label: '矩形', icon: <BorderOutlined /> },
    { key: 'circle', label: '圆形', icon: <RadiusSettingOutlined /> },
    { key: 'freehand', label: '画笔', icon: <EditOutlined /> }
  ];

  const activeMask = regions.find(r => r.id === activeRegionId);

  return (
    <Card 
      title="🎭 蒙版编辑" 
      size="small"
      style={{ background: '#404040', borderColor: '#555555' }}
      headStyle={{ color: '#ffffff', borderBottom: '1px solid #555555' }}
      bodyStyle={{ padding: '12px' }}
    >
      {/* 工具栏 */}
      <div style={{ marginBottom: '12px' }}>
        <Text style={{ color: '#cccccc', fontSize: '12px', display: 'block', marginBottom: '8px' }}>
          选择工具:
        </Text>
        <Space wrap>
          {tools.map(tool => (
            <Button
              key={tool.key}
              type={currentTool === tool.key ? 'primary' : 'default'}
              size="small"
              icon={tool.icon}
              onClick={() => dispatch(setCurrentTool(tool.key as any))}
              disabled={isEditing}
            >
              {tool.label}
            </Button>
          ))}
        </Space>
      </div>

      {/* 当前蒙版信息 */}
      {activeMask && (
        <div style={{ 
          background: '#3c3c3c', 
          padding: '8px', 
          borderRadius: '4px',
          marginBottom: '12px' 
        }}>
          <Text strong style={{ color: '#ffffff' }}>当前蒙版: {activeMask.name}</Text>
          <br />
          <Text style={{ color: '#cccccc', fontSize: '12px' }}>
            📍 位置: X:{activeMask.coordinates.x}, Y:{activeMask.coordinates.y}
          </Text>
          <br />
          <Text style={{ color: '#cccccc', fontSize: '12px' }}>
            📏 大小: {activeMask.coordinates.width}×{activeMask.coordinates.height}
          </Text>
        </div>
      )}

      {/* 操作按钮 */}
      <Space style={{ width: '100%', marginBottom: '12px' }}>
        <Button 
          type="primary" 
          size="small" 
          icon={<PlusOutlined />}
          disabled={isEditing}
        >
          新建蒙版
        </Button>
        <Button 
          danger 
          size="small" 
          icon={<DeleteOutlined />}
          disabled={!activeMask || isEditing}
          onClick={() => activeMask && dispatch(deleteMask(activeMask.id))}
        >
          删除
        </Button>
        <Button 
          size="small" 
          icon={<ClearOutlined />}
          disabled={regions.length === 0 || isEditing}
          onClick={() => dispatch(clearAllMasks())}
        >
          清除所有
        </Button>
      </Space>

      {/* 蒙版列表 */}
      {regions.length > 0 && (
        <div>
          <Text style={{ color: '#cccccc', fontSize: '12px', display: 'block', marginBottom: '8px' }}>
            蒙版列表:
          </Text>
          <List
            size="small"
            dataSource={regions}
            renderItem={(region) => (
              <List.Item 
                style={{ 
                  padding: '4px 8px', 
                  cursor: 'pointer',
                  background: region.selected ? 'rgba(24, 144, 255, 0.2)' : 'transparent',
                  borderRadius: '4px'
                }}
                onClick={() => dispatch(selectMask(region.id))}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                  <div 
                    style={{
                      width: '12px',
                      height: '12px',
                      backgroundColor: region.color,
                      borderRadius: '2px',
                      border: '1px solid #666666'
                    }}
                  />
                  <Text style={{ color: '#ffffff', flex: 1, fontSize: '12px' }}>
                    {region.name}
                  </Text>
                  <Tag size="small" color={region.visible ? 'green' : 'default'}>
                    {region.visible ? '显示' : '隐藏'}
                  </Tag>
                </div>
              </List.Item>
            )}
          />
        </div>
      )}
    </Card>
  );
};

export default MaskEditorSection;