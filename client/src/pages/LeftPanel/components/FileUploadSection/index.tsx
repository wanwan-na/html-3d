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
  const dispatch = useDispatch();
  const { loading } = useSelector((state: RootState) => state.model);
  const { uploading, uploadProgress } = useSelector((state: RootState) => state.texture);

  const uploadProps = {
    name: 'glb',
    multiple: false,
    action: '/api/upload/glb',
    accept: '.glb',
    showUploadList: false,
    beforeUpload: (file: File) => {
      // 验证文件格式和大小
      const isGLB = file.name.toLowerCase().endsWith('.glb');
      if (!isGLB) {
        message.error('艹！只支持GLB格式文件');
        return false;
      }
      
      const isLt100M = file.size / 1024 / 1024 < 100;
      if (!isLt100M) {
        message.error('艹！文件太大了，不能超过100MB');
        return false;
      }
      
      // 开始上传，设置加载状态
      dispatch(setLoading(true));
      message.loading('老王我正在上传文件...', 0);
      
      return true;
    },
    onChange: (info: any) => {
      console.log('上传状态变化:', info);
      
      const { status, response } = info.file;
      
      if (status === 'uploading') {
        // 上传中
        console.log('文件上传中...');
      } else if (status === 'done') {
        // 上传成功
        message.destroy(); // 清除loading消息
        
        if (response && response.modelData) {
          // 解析后端返回的GLB数据并更新Redux状态
          const { file: fileInfo, modelData } = response;
          
          dispatch(setModelData({
            modelId: fileInfo.id,
            modelName: fileInfo.originalName,
            nodes: modelData.nodes || [],
            meshes: modelData.meshes || [],
            materials: modelData.materials || [],
            textures: modelData.textures || [],
            triangleCount: modelData.metadata?.triangleCount || 0,
            vertexCount: modelData.metadata?.vertexCount || 0,
            boundingBox: modelData.metadata?.boundingBox || { min: [-1, -1, -1], max: [1, 1, 1] }
          }));
          
          message.success(`艹！GLB文件上传成功！节点: ${modelData.nodes?.length || 0}, 网格: ${modelData.meshes?.length || 0}, 材质: ${modelData.materials?.length || 0}`);
          
          console.log('GLB解析数据:', modelData);
        } else {
          dispatch(setError('上传成功但解析数据格式错误'));
          message.error('艹！上传成功但数据格式有问题');
        }
      } else if (status === 'error') {
        // 上传失败
        message.destroy(); // 清除loading消息
        dispatch(setError('文件上传失败'));
        message.error('艹！文件上传失败了');
        console.error('上传错误:', info.file.error);
      }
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
      
      {(uploading || loading) && (
        <div style={{ marginTop: '12px' }}>
          <Progress percent={uploadProgress} size="small" />
          <Text type="secondary">{loading ? '老王我正在解析文件...' : '老王我正在上传文件...'}</Text>
        </div>
      )}
    </Card>
  );
};

export default FileUploadSection;