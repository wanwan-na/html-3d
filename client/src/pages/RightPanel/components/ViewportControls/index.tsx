import React from 'react';
import { Space, Button, Tooltip } from 'antd';
import { 
  ReloadOutlined, 
  BorderOutlined, 
  AimOutlined,
  CameraOutlined,
  BulbOutlined,
  SettingOutlined
} from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { updateViewportSettings } from '@store/slices/uiSlice';

/**
 * 视口控制工具栏
 * 老王我写的3D视图控制组件
 */
const ViewportControls: React.FC = () => {
  const dispatch = useDispatch();
  const { viewport } = useSelector((state: RootState) => state.ui);

  const controls = [
    {
      key: 'reset',
      icon: <ReloadOutlined />,
      tooltip: '重置视角',
      onClick: () => console.log('重置视角')
    },
    {
      key: 'grid',
      icon: <BorderOutlined />,
      tooltip: viewport.showGrid ? '隐藏网格' : '显示网格',
      active: viewport.showGrid,
      onClick: () => dispatch(updateViewportSettings({ showGrid: !viewport.showGrid }))
    },
    {
      key: 'axes',
      icon: <AimOutlined />,
      tooltip: viewport.showAxes ? '隐藏坐标轴' : '显示坐标轴',
      active: viewport.showAxes,
      onClick: () => dispatch(updateViewportSettings({ showAxes: !viewport.showAxes }))
    },
    {
      key: 'camera',
      icon: <CameraOutlined />,
      tooltip: '相机设置',
      onClick: () => console.log('相机设置')
    },
    {
      key: 'lighting',
      icon: <BulbOutlined />,
      tooltip: '光照设置',
      onClick: () => console.log('光照设置')
    },
    {
      key: 'settings',
      icon: <SettingOutlined />,
      tooltip: '渲染设置',
      onClick: () => console.log('渲染设置')
    }
  ];

  return (
    <div style={{
      position: 'absolute',
      top: '12px',
      right: '12px',
      background: 'rgba(60, 60, 60, 0.9)',
      backdropFilter: 'blur(4px)',
      borderRadius: '8px',
      padding: '8px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)'
    }}>
      <Space size="small">
        {controls.map(control => (
          <Tooltip key={control.key} title={control.tooltip}>
            <Button
              type={control.active ? 'primary' : 'text'}
              size="small"
              icon={control.icon}
              onClick={control.onClick}
              style={{
                color: control.active ? '#ffffff' : '#cccccc',
                backgroundColor: control.active ? '#1890ff' : 'transparent'
              }}
            />
          </Tooltip>
        ))}
      </Space>
    </div>
  );
};

export default ViewportControls;