import React from 'react';
import { Card, Upload, Row, Col, Image, Button, Slider, Typography, Space, Empty } from 'antd';
import { PlusOutlined, CloudUploadOutlined } from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { selectTexture, updateTextureSettings } from '@store/slices/textureSlice';

const { Text } = Typography;

/**
 * 贴图管理面板
 * 老王我写的贴图管理组件
 */
const TextureManagerSection: React.FC = () => {
  const dispatch = useDispatch();
  const { uploadedTextures, activeTextureId, textureSettings } = useSelector((state: RootState) => state.texture);

  const uploadProps = {
    name: 'texture',
    action: '/api/upload/texture',
    accept: '.jpg,.jpeg,.png,.webp',
    showUploadList: false,
    beforeUpload: () => {
      // TODO: 实现上传前验证
      return true;
    },
    onChange: (info: any) => {
      // TODO: 实现上传状态处理
      console.log('贴图上传状态:', info);
    }
  };

  const activeTexture = uploadedTextures.find(t => t.id === activeTextureId);

  return (
    <Card 
      title="🖼️ 贴图管理" 
      size="small"
      style={{ background: '#404040', borderColor: '#555555' }}
      headStyle={{ color: '#ffffff', borderBottom: '1px solid #555555' }}
      bodyStyle={{ padding: '12px' }}
    >
      {/* 上传按钮 */}
      <Space style={{ width: '100%', marginBottom: '12px' }}>
        <Upload {...uploadProps}>
          <Button 
            type="primary" 
            size="small" 
            icon={<CloudUploadOutlined />}
          >
            上传贴图
          </Button>
        </Upload>
        <Button size="small">本地素材</Button>
      </Space>

      {/* 已上传贴图 */}
      {uploadedTextures.length > 0 ? (
        <>
          <Text style={{ color: '#cccccc', fontSize: '12px', display: 'block', marginBottom: '8px' }}>
            已上传贴图:
          </Text>
          <Row gutter={[8, 8]} style={{ marginBottom: '12px' }}>
            {uploadedTextures.map((texture) => (
              <Col span={8} key={texture.id}>
                <div 
                  style={{
                    cursor: 'pointer',
                    border: texture.id === activeTextureId ? '2px solid #1890ff' : '2px solid transparent',
                    borderRadius: '4px',
                    overflow: 'hidden',
                    background: '#3c3c3c'
                  }}
                  onClick={() => dispatch(selectTexture(texture.id))}
                >
                  <Image
                    src={texture.thumbnailUrl || texture.url}
                    alt={texture.name}
                    preview={false}
                    width="100%"
                    height={60}
                    style={{ objectFit: 'cover' }}
                  />
                  <div style={{ 
                    padding: '4px', 
                    textAlign: 'center',
                    background: '#333333' 
                  }}>
                    <Text 
                      style={{ 
                        color: '#ffffff', 
                        fontSize: '10px',
                        display: 'block',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {texture.originalName}
                    </Text>
                  </div>
                </div>
              </Col>
            ))}
          </Row>
        </>
      ) : (
        <Empty 
          description="暂无贴图文件"
          style={{ color: '#cccccc', margin: '20px 0' }}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      )}

      {/* 贴图属性 */}
      {activeTexture && (
        <div style={{ 
          background: '#3c3c3c', 
          padding: '12px', 
          borderRadius: '4px',
          marginBottom: '12px' 
        }}>
          <Text strong style={{ color: '#ffffff', display: 'block', marginBottom: '8px' }}>
            贴图属性:
          </Text>
          <Text style={{ color: '#cccccc', fontSize: '12px', display: 'block' }}>
            📁 文件: {activeTexture.originalName}
          </Text>
          <Text style={{ color: '#cccccc', fontSize: '12px', display: 'block' }}>
            📐 尺寸: {activeTexture.width}×{activeTexture.height}
          </Text>
          <Text style={{ color: '#cccccc', fontSize: '12px', display: 'block' }}>
            💾 大小: {activeTexture.formattedSize}
          </Text>
        </div>
      )}

      {/* 贴图调整 */}
      {activeTexture && (
        <div style={{ marginBottom: '12px' }}>
          <Text strong style={{ color: '#ffffff', display: 'block', marginBottom: '8px' }}>
            🎨 贴图调整:
          </Text>
          
          {/* 缩放 */}
          <div style={{ marginBottom: '8px' }}>
            <Text style={{ color: '#cccccc', fontSize: '12px' }}>
              缩放: {(textureSettings.scale * 100).toFixed(0)}%
            </Text>
            <Slider
              min={0.1}
              max={3}
              step={0.1}
              value={textureSettings.scale}
              onChange={(value) => dispatch(updateTextureSettings({ scale: value }))}
              tooltip={{ formatter: (value) => `${(value! * 100).toFixed(0)}%` }}
            />
          </div>

          {/* 旋转 */}
          <div style={{ marginBottom: '8px' }}>
            <Text style={{ color: '#cccccc', fontSize: '12px' }}>
              旋转: {textureSettings.rotation}°
            </Text>
            <Slider
              min={0}
              max={360}
              step={1}
              value={textureSettings.rotation}
              onChange={(value) => dispatch(updateTextureSettings({ rotation: value }))}
              tooltip={{ formatter: (value) => `${value}°` }}
            />
          </div>

          {/* 透明度 */}
          <div style={{ marginBottom: '12px' }}>
            <Text style={{ color: '#cccccc', fontSize: '12px' }}>
              透明度: {(textureSettings.opacity * 100).toFixed(0)}%
            </Text>
            <Slider
              min={0}
              max={1}
              step={0.01}
              value={textureSettings.opacity}
              onChange={(value) => dispatch(updateTextureSettings({ opacity: value }))}
              tooltip={{ formatter: (value) => `${(value! * 100).toFixed(0)}%` }}
            />
          </div>
        </div>
      )}

      {/* 应用按钮 */}
      {activeTexture && (
        <Space style={{ width: '100%' }}>
          <Button type="primary" size="small" disabled>
            应用到蒙版
          </Button>
          <Button size="small">
            预览效果
          </Button>
        </Space>
      )}
    </Card>
  );
};

export default TextureManagerSection;