import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Card, Button, Space, Slider, message, Upload, Select, Progress, Alert, Divider, Typography, Tag } from 'antd';
import {
  CameraOutlined,
  DownloadOutlined,
  CloudUploadOutlined,
  SettingOutlined,
  ThunderboltOutlined,
  EyeOutlined,
  CheckCircleOutlined,
  ExclamationCircleOutlined
} from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { RootState } from '@store';
import blenderApi, { SixViewOptions, BlenderSystemInfo } from '@services/blenderApi';
import type { UploadFile } from 'antd/es/upload/interface';

const { Title, Text, Paragraph } = Typography;
const { Option } = Select;

interface BlenderSixViewEditorProps {
  className?: string;
}

const BlenderSixViewEditor: React.FC<BlenderSixViewEditorProps> = ({ className }) => {
  const { modelData, selectedMesh } = useSelector((state: RootState) => state.model);

  // 状态管理
  const [systemInfo, setSystemInfo] = useState<BlenderSystemInfo | null>(null);
  const [isCheckingSystem, setIsCheckingSystem] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState(0);
  const [sixViewResults, setSixViewResults] = useState<any>(null);

  // 渲染选项
  const [renderOptions, setRenderOptions] = useState<SixViewOptions>({
    resolution: 1024,
    samples: 64,
    format: 'png',
    transparent: true,
    lighting: 'studio'
  });

  // 文件上传
  const [modelFile, setModelFile] = useState<UploadFile | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  // 检查系统状态
  const checkSystemStatus = useCallback(async () => {
    setIsCheckingSystem(true);
    try {
      const info = await blenderApi.getSystemInfo();
      setSystemInfo(info);

      if (!info.blender.available) {
        message.warning('Blender未安装或配置不正确，请检查系统设置');
      }
    } catch (error: any) {
      console.error('检查系统状态失败:', error);
      message.error('检查系统状态失败: ' + (error.message || '未知错误'));
    } finally {
      setIsCheckingSystem(false);
    }
  }, []);

  // 初始化时检查系统
  useEffect(() => {
    checkSystemStatus();
  }, [checkSystemStatus]);

  // 生成六视图
  const generateSixViews = useCallback(async () => {
    if (!modelFile) {
      message.warning('请先上传3D模型文件');
      return;
    }

    if (!systemInfo?.blender.available) {
      message.error('Blender不可用，请检查系统配置');
      return;
    }

    setIsGenerating(true);
    setGenerationProgress(0);

    try {
      // 模拟进度更新
      const progressInterval = setInterval(() => {
        setGenerationProgress(prev => Math.min(prev + 10, 90));
      }, 500);

      const result = await blenderApi.generateSixViews(modelFile.originFileObj as File, renderOptions);

      clearInterval(progressInterval);
      setGenerationProgress(100);

      setSixViewResults(result);
      message.success('六视图生成成功！');

    } catch (error: any) {
      console.error('生成六视图失败:', error);
      message.error('生成六视图失败: ' + (error.message || '未知错误'));
      setGenerationProgress(0);
    } finally {
      setIsGenerating(false);
    }
  }, [modelFile, renderOptions, systemInfo]);

  // 下载六视图
  const downloadSixViews = useCallback(async () => {
    if (!sixViewResults) return;

    try {
      // 创建ZIP下载包
      const zipData = {
        views: sixViewResults.views,
        metadata: sixViewResults.metadata
      };

      const blob = new Blob([JSON.stringify(zipData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `six-views-${Date.now()}.json`;
      link.click();
      URL.revokeObjectURL(url);

      message.success('六视图数据已下载');
    } catch (error) {
      console.error('下载失败:', error);
      message.error('下载失败');
    }
  }, [sixViewResults]);

  // 系统状态指示器
  const renderSystemStatus = () => {
    if (isCheckingSystem) {
      return <Tag color="processing">检查中...</Tag>;
    }

    if (!systemInfo) {
      return <Tag color="error">系统未知</Tag>;
    }

    return (
      <Space>
        <Tag color={systemInfo.blender.available ? 'success' : 'error'} icon={systemInfo.blender.available ? <CheckCircleOutlined /> : <ExclamationCircleOutlined />}>
          Blender {systemInfo.blender.available ? '可用' : '不可用'}
        </Tag>
        {systemInfo.blender.version && (
          <Text type="secondary">版本: {systemInfo.blender.version}</Text>
        )}
      </Space>
    );
  };

  // 六视图结果展示
  const renderSixViewResults = () => {
    if (!sixViewResults) return null;

    return (
      <Card size="small" title="六视图结果" className="mt-4">
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(sixViewResults.views).map(([viewName, viewData]: [string, any]) => (
            <div key={viewName} className="text-center">
              <img
                src={viewData.imageUrl}
                alt={`${viewName} 视图`}
                className="w-full h-24 object-cover border border-gray-200 rounded"
                onError={(e) => {
                  console.error(`Failed to load image for ${viewName}:`, viewData.imageUrl);
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
              <Text className="text-xs">{viewName}</Text>
            </div>
          ))}
        </div>

        <Divider />

        <Space direction="vertical" className="w-full">
          <div>
            <Text strong>渲染信息:</Text>
            <div className="text-sm text-gray-600">
              <div>渲染时间: {sixViewResults.metadata?.renderTime?.toFixed(2)}秒</div>
              <div>顶点数: {sixViewResults.metadata?.vertexCount}</div>
              <div>面数: {sixViewResults.metadata?.faceCount}</div>
            </div>
          </div>

          <Space>
            <Button
              icon={<DownloadOutlined />}
              onClick={downloadSixViews}
              size="small"
            >
              下载结果
            </Button>
            <Button
              icon={<EyeOutlined />}
              size="small"
              onClick={() => {
                // TODO: 在3D视图中显示六视图
                message.info('六视图预览功能开发中...');
              }}
            >
              3D预览
            </Button>
          </Space>
        </Space>
      </Card>
    );
  };

  return (
    <div className={className}>
      <Card
        title={
          <Space>
            <CameraOutlined />
            <span>Blender六视图渲染</span>
          </Space>
        }
        size="small"
        extra={renderSystemStatus()}
      >
        {/* 系统警告 */}
        {systemInfo && !systemInfo.blender.available && (
          <Alert
            message="Blender不可用"
            description="请确保Blender已正确安装并配置在系统PATH中，或设置BLENDER_PATH环境变量"
            type="warning"
            closable
            className="mb-4"
          />
        )}

        {/* 模型上传 */}
        <div className="mb-4">
          <Title level={5}>1. 上传3D模型</Title>
          <Upload
            accept=".glb,.gltf,.obj,.fbx"
            maxCount={1}
            fileList={modelFile ? [modelFile] : []}
            beforeUpload={(file) => {
              const isValidFormat = blenderApi.validateFileFormat(file, 'model');
              if (!isValidFormat) {
                message.error('不支持的文件格式，请选择GLB、GLTF、OBJ或FBX格式');
                return false;
              }

              setModelFile({
                uid: file.name,
                name: file.name,
                status: 'done',
                originFileObj: file
              });

              return false; // 阻止自动上传
            }}
            onRemove={() => {
              setModelFile(null);
              setSixViewResults(null);
            }}
          >
            <Button icon={<CloudUploadOutlined />} loading={isUploading}>
              选择3D模型文件
            </Button>
          </Upload>
        </div>

        {/* 渲染设置 */}
        <div className="mb-4">
          <Title level={5}>2. 渲染设置</Title>
          <Space direction="vertical" className="w-full">
            <div>
              <Text>分辨率: {renderOptions.resolution}x{renderOptions.resolution}</Text>
              <Slider
                min={512}
                max={2048}
                step={256}
                value={renderOptions.resolution}
                onChange={(value) => setRenderOptions(prev => ({ ...prev, resolution: value }))}
                marks={{
                  512: '512',
                  1024: '1024',
                  2048: '2048'
                }}
              />
            </div>

            <div>
              <Text>采样数: {renderOptions.samples}</Text>
              <Slider
                min={32}
                max={256}
                step={32}
                value={renderOptions.samples}
                onChange={(value) => setRenderOptions(prev => ({ ...prev, samples: value }))}
                marks={{
                  32: '32',
                  64: '64',
                  128: '128',
                  256: '256'
                }}
              />
            </div>

            <div>
              <Space>
                <Text>照明方式:</Text>
                <Select
                  value={renderOptions.lighting}
                  onChange={(value) => setRenderOptions(prev => ({ ...prev, lighting: value }))}
                  style={{ width: 120 }}
                >
                  <Option value="studio">工作室</Option>
                  <Option value="natural">自然光</Option>
                  <Option value="minimal">最小</Option>
                </Select>

                <Text>输出格式:</Text>
                <Select
                  value={renderOptions.format}
                  onChange={(value) => setRenderOptions(prev => ({ ...prev, format: value }))}
                  style={{ width: 80 }}
                >
                  <Option value="png">PNG</Option>
                  <Option value="jpg">JPG</Option>
                  <Option value="tiff">TIFF</Option>
                </Select>
              </Space>
            </div>
          </Space>
        </div>

        {/* 生成按钮 */}
        <div className="mb-4">
          <Space>
            <Button
              type="primary"
              icon={<ThunderboltOutlined />}
              onClick={generateSixViews}
              loading={isGenerating}
              disabled={!modelFile || !systemInfo?.blender.available}
              size="large"
            >
              {isGenerating ? '生成中...' : '生成六视图'}
            </Button>

            <Button
              icon={<SettingOutlined />}
              onClick={checkSystemStatus}
              loading={isCheckingSystem}
            >
              检查系统
            </Button>
          </Space>
        </div>

        {/* 进度条 */}
        {isGenerating && (
          <div className="mb-4">
            <Progress
              percent={generationProgress}
              status={generationProgress === 100 ? 'success' : 'active'}
              showInfo={true}
            />
            <Text className="text-sm text-gray-500">
              正在使用Blender渲染六个视角的高质量图像...
            </Text>
          </div>
        )}

        {/* 结果展示 */}
        {renderSixViewResults()}
      </Card>
    </div>
  );
};

export default BlenderSixViewEditor;