import React from 'react';
import { Typography, Space, Button } from 'antd';
import { 
  FileOutlined, 
  SaveOutlined, 
  FolderOpenOutlined, 
  SettingOutlined,
  QuestionCircleOutlined
} from '@ant-design/icons';

const { Title } = Typography;

/**
 * 顶部导航栏
 * 老王我写的导航组件
 */
const TopNavigationBar: React.FC = () => {
  return (
    <div style={{ 
      display: 'flex', 
      justifyContent: 'space-between', 
      alignItems: 'center',
      width: '100%' 
    }}>
      <Title level={5} style={{ margin: 0, color: '#ffffff' }}>
        🎨 3D贴图编辑器
      </Title>
      
      <Space size="small">
        <Button type="text" size="small" icon={<FileOutlined />} />
        <Button type="text" size="small" icon={<FolderOpenOutlined />} />
        <Button type="text" size="small" icon={<SaveOutlined />} />
        <Button type="text" size="small" icon={<QuestionCircleOutlined />} />
        <Button type="text" size="small" icon={<SettingOutlined />} />
      </Space>
    </div>
  );
};

export default TopNavigationBar;