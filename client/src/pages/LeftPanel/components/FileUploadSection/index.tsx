import React from 'react';
import { Card, Upload, Typography, Progress, message } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { setLoading, setModelData, setError } from '@store/slices/modelSlice';

const { Dragger } = Upload;
const { Text } = Typography;

/**
 * 文件上传区域
 * 老王我写的拖拽上传组件
 */
const FileUploadSection: React.FC = () => {
  const { uploading, uploadProgress } = useSelector((state: RootState) => state.texture);

  const uploadProps = {
    name: 'glb',
    multiple: false,
    action: '/api/upload/glb',
    accept: '.glb',
    showUploadList: false,
    beforeUpload: () => {
      // TODO: 实现上传前的验证逻辑
      return true;
    },
    onChange: (info: any) => {
      // TODO: 实现上传状态处理
      console.log('上传状态变化:', info);
    }
  };

  return (
    <Card 
      title="📁 文件上传" 
      size="small"
      style={{ background: '#404040', borderColor: '#555555' }}
      headStyle={{ color: '#ffffff', borderBottom: '1px solid #555555' }}
      bodyStyle={{ padding: '12px' }}
    >
      <Dragger {...uploadProps} style={{ background: '#3c3c3c', borderColor: '#666666' }}>
        <p className="ant-upload-drag-icon">
          <InboxOutlined style={{ color: '#1890ff' }} />
        </p>
        <p className="ant-upload-text" style={{ color: '#ffffff' }}>
          拖拽GLB文件到此处上传
        </p>
        <p className="ant-upload-hint" style={{ color: '#cccccc' }}>
          或点击选择文件，支持GLB格式
        </p>
      </Dragger>
      
      {uploading && (
        <div style={{ marginTop: '12px' }}>
          <Progress percent={uploadProgress} size="small" />
          <Text type="secondary">老王我正在上传文件...</Text>
        </div>
      )}
    </Card>
  );
};

export default FileUploadSection;