import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Card, Button, Divider, Space, Slider, message, Typography, Select, Upload, Segmented, Tag, List } from 'antd';
import { ZoomInOutlined, ZoomOutOutlined, ReloadOutlined, EditOutlined, SaveOutlined, EyeOutlined, CloudUploadOutlined, DragOutlined, RotateLeftOutlined, FullscreenOutlined, BorderOutlined, RadiusSettingOutlined, PlusOutlined, DeleteOutlined, ClearOutlined } from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { applyTextureToMask, addUploadedTexture, selectTexture, setUploading, setUploadError } from '@store/slices/textureSlice';
import { setCurrentTool, selectMask, deleteMask, clearAllMasks } from '@store/slices/maskSlice';

const { Text } = Typography;
const { Option } = Select;

/**
 * UV编辑器组件 - 真实UV展开版本
 * 老王我重新设计的UV编辑器，显示真正的UV展开图，集成蒙版编辑功能
 */
const UVEditorSection: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dispatch = useDispatch();
  
  // 编辑模式状态
  const [editMode, setEditMode] = useState<'texture' | 'mask'>('texture');
  
  // 状态管理
  const [zoom, setZoom] = useState(100);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDrawingMask, setIsDrawingMask] = useState(false);
  const [maskPath, setMaskPath] = useState<{x: number, y: number}[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{x: number, y: number} | null>(null);
  const [showWireframe, setShowWireframe] = useState(true);
  const [selectedPrimitive, setSelectedPrimitive] = useState<number>(0);
  
  // 贴图交互状态
  const [textureMode, setTextureMode] = useState<'none' | 'move' | 'resize' | 'rotate'>('none');
  const [textureTransform, setTextureTransform] = useState({
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0
  });
  
  // 贴图上传配置
  const uploadProps = {
    name: 'texture',
    action: '/api/upload/texture',
    accept: '.jpg,.jpeg,.png,.webp',
    showUploadList: false,
    beforeUpload: (file: File) => {
      // 验证文件格式和大小
      const isImage = file.type.startsWith('image/');
      if (!isImage) {
        message.error('艹！只支持图片格式文件');
        return false;
      }
      
      const isLt10M = file.size / 1024 / 1024 < 10;
      if (!isLt10M) {
        message.error('艹！贴图文件不能超过10MB');
        return false;
      }
      
      // 开始上传，设置状态
      dispatch(setUploading(true));
      message.loading('老王我正在上传贴图...', 0);
      
      return true;
    },
    onChange: (info: any) => {
      console.log('贴图上传状态:', info);
      
      const { status, response } = info.file;
      
      if (status === 'uploading') {
        console.log('贴图上传中...');
      } else if (status === 'done') {
        message.destroy(); // 清除loading消息
        
        if (response && response.file && response.imageInfo) {
          // 解析后端返回的贴图数据并更新Redux状态
          const { file: fileInfo, imageInfo } = response;
          
          const textureFile = {
            id: fileInfo.id,
            name: fileInfo.filename,
            originalName: fileInfo.originalName,
            filename: fileInfo.filename,
            size: fileInfo.size,
            formattedSize: fileInfo.formattedSize,
            mimetype: fileInfo.mimetype,
            uploadTime: fileInfo.uploadTime,
            url: fileInfo.url,
            thumbnailUrl: fileInfo.thumbnailUrl,
            width: imageInfo.width,
            height: imageInfo.height,
            format: imageInfo.format,
            hasAlpha: imageInfo.hasAlpha,
            channels: imageInfo.channels
          };
          
          dispatch(addUploadedTexture(textureFile));
          dispatch(selectTexture(textureFile.id)); // 自动选中新上传的贴图
          
          message.success(`艹！贴图上传成功！尺寸: ${imageInfo.width}×${imageInfo.height}, 大小: ${fileInfo.formattedSize}`);
          
          console.log('贴图解析数据:', { fileInfo, imageInfo });
        } else {
          dispatch(setUploadError('上传成功但解析数据格式错误'));
          message.error('艹！上传成功但数据格式有问题');
        }
      } else if (status === 'error') {
        message.destroy(); // 清除loading消息
        dispatch(setUploadError('贴图文件上传失败'));
        message.error('艹！贴图文件上传失败了');
        console.error('贴图上传错误:', info.file.error);
      }
    }
  };
  const [textureImageRef, setTextureImageRef] = useState<HTMLImageElement | null>(null);
  const [isTextureHovered, setIsTextureHovered] = useState(false);
  
  // Redux状态
  const { nodes, meshes, selectedNodeId } = useSelector((state: RootState) => state.model);
  const { uploadedTextures, activeTextureId, textureSettings, appliedTextures } = useSelector((state: RootState) => state.texture);
  const { regions, activeRegionId, currentTool, isEditing } = useSelector((state: RootState) => state.mask);

  // 获取当前选中的节点和网格
  const selectedNode = nodes.find(n => n.id === selectedNodeId);
  const selectedMesh = selectedNode?.mesh ? 
    meshes.find(m => m.id === selectedNode.mesh) : 
    null;
  const activeTexture = uploadedTextures.find(t => t.id === activeTextureId);

  // 获取当前选中的图元
  const currentPrimitive = selectedMesh?.primitives?.[selectedPrimitive];

  // 加载贴图图片
  useEffect(() => {
    if (activeTexture) {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => {
        setTextureImageRef(image);
        console.log(`贴图加载成功: ${activeTexture.originalName}`);
      };
      image.onerror = () => {
        console.error('贴图加载失败:', activeTexture.url);
        setTextureImageRef(null);
      };
      image.src = activeTexture.url;
    } else {
      setTextureImageRef(null);
    }
  }, [activeTexture]);

  // 计算贴图区域
  const getTextureRect = (offsetX: number, offsetY: number, size: number) => {
    const textureSize = size * 0.6 * textureTransform.scale;
    const textureX = offsetX + size / 2 - textureSize / 2 + textureTransform.x;
    const textureY = offsetY + size / 2 - textureSize / 2 + textureTransform.y;
    
    return {
      x: textureX,
      y: textureY,
      width: textureSize,
      height: textureSize
    };
  };

  // 检测鼠标是否在贴图区域内
  const isMouseInTextureArea = (mouseX: number, mouseY: number, offsetX: number, offsetY: number, size: number) => {
    if (!activeTexture || !textureImageRef) return false;
    
    const rect = getTextureRect(offsetX, offsetY, size);
    return mouseX >= rect.x && mouseX <= rect.x + rect.width &&
           mouseY >= rect.y && mouseY <= rect.y + rect.height;
  };

  // 检测鼠标是否在贴图调整控制点上
  const getTextureControlPoint = (mouseX: number, mouseY: number, offsetX: number, offsetY: number, size: number) => {
    if (!activeTexture || !textureImageRef) return null;
    
    const rect = getTextureRect(offsetX, offsetY, size);
    const handleSize = 12;
    
    // 中心旋转控制点
    const centerX = rect.x + rect.width / 2;
    const centerY = rect.y + rect.height / 2;
    const distance = Math.sqrt(Math.pow(mouseX - centerX, 2) + Math.pow(mouseY - centerY, 2));
    if (distance <= handleSize) {
      return 'rotate';
    }
    
    // 四个角的控制点
    const handles = [
      { type: 'resize', x: rect.x + rect.width, y: rect.y + rect.height }, // 右下角
      { type: 'resize', x: rect.x, y: rect.y }, // 左上角
      { type: 'resize', x: rect.x + rect.width, y: rect.y }, // 右上角
      { type: 'resize', x: rect.x, y: rect.y + rect.height }, // 左下角
    ];
    
    for (const handle of handles) {
      const handleDistance = Math.sqrt(Math.pow(mouseX - handle.x, 2) + Math.pow(mouseY - handle.y, 2));
      if (handleDistance <= handleSize) {
        return handle.type;
      }
    }
    
    return null;
  };

  // 绘制UV编辑器
  const drawUVEditor = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 清空画布
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // 绘制背景
    drawBackground(ctx, canvas.width, canvas.height);
    
    // 计算UV区域
    const uvSize = Math.min(canvas.width, canvas.height) - 80;
    const offsetX = (canvas.width - uvSize) / 2 + panOffset.x;
    const offsetY = (canvas.height - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;
    
    // 绘制UV边界框和网格
    drawUVFrame(ctx, offsetX, offsetY, scaledSize);
    
    if (!selectedMesh || !currentPrimitive) {
      drawHelpText(ctx, canvas.width, canvas.height);
      return;
    }
    
    // 绘制真实UV展开图
    drawRealUVLayout(ctx, offsetX, offsetY, scaledSize);
    
    // 绘制蒙版区域
    if (maskPath.length > 0) {
      drawMask(ctx, maskPath);
    }
    
    // 绘制应用的贴图
    if (activeTexture) {
      drawTextureOverlay(ctx, offsetX, offsetY, scaledSize);
    }
    
  }, [selectedMesh, currentPrimitive, zoom, panOffset, activeTexture, maskPath, showWireframe]);

  // 绘制背景
  const drawBackground = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    // 深色背景
    ctx.fillStyle = '#1a1a1a';
    ctx.fillRect(0, 0, width, height);
    
    // 添加纹理背景
    const gradient = ctx.createRadialGradient(width/2, height/2, 0, width/2, height/2, Math.max(width, height)/2);
    gradient.addColorStop(0, 'rgba(40, 40, 40, 0.3)');
    gradient.addColorStop(1, 'rgba(20, 20, 20, 0.8)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  };

  // 绘制UV框架
  const drawUVFrame = (ctx: CanvasRenderingContext2D, offsetX: number, offsetY: number, size: number) => {
    // 绘制主UV边界
    ctx.strokeStyle = '#444444';
    ctx.lineWidth = 2;
    ctx.strokeRect(offsetX, offsetY, size, size);
    
    // 绘制网格
    if (showWireframe) {
      const gridSize = size / 10;
      ctx.strokeStyle = '#333333';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      
      for (let i = 1; i < 10; i++) {
        // 垂直线
        ctx.beginPath();
        ctx.moveTo(offsetX + i * gridSize, offsetY);
        ctx.lineTo(offsetX + i * gridSize, offsetY + size);
        ctx.stroke();
        
        // 水平线
        ctx.beginPath();
        ctx.moveTo(offsetX, offsetY + i * gridSize);
        ctx.lineTo(offsetX + size, offsetY + i * gridSize);
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }
    
    // 绘制UV坐标标识
    ctx.fillStyle = '#888888';
    ctx.font = '12px monospace';
    ctx.fillText('(0,0)', offsetX - 30, offsetY + size + 20);
    ctx.fillText('(1,0)', offsetX + size - 20, offsetY + size + 20);
    ctx.fillText('(0,1)', offsetX - 30, offsetY - 5);
    ctx.fillText('(1,1)', offsetX + size - 20, offsetY - 5);
    
    // 轴标识
    ctx.fillStyle = '#1890ff';
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('U →', offsetX + size / 2 - 15, offsetY + size + 35);
    ctx.fillText('V ↑', offsetX - 45, offsetY + size / 2);
  };

  // 绘制真实UV展开图
  const drawRealUVLayout = (ctx: CanvasRenderingContext2D, offsetX: number, offsetY: number, size: number) => {
    if (!currentPrimitive || !currentPrimitive.uvCoordinates || !currentPrimitive.indices) {
      return;
    }

    const { uvCoordinates, indices } = currentPrimitive;
    
    console.log(`绘制UV展开图: ${uvCoordinates.length} 个UV点, ${indices.length} 个索引`);

    // 设置渲染样式
    ctx.save();
    
    // 绘制UV三角形
    const triangleCount = Math.floor(indices.length / 3);
    const maxTriangles = Math.min(triangleCount, 1000); // 性能限制
    
    for (let i = 0; i < maxTriangles; i++) {
      const i0 = indices[i * 3];
      const i1 = indices[i * 3 + 1];
      const i2 = indices[i * 3 + 2];
      
      if (i0 < uvCoordinates.length && i1 < uvCoordinates.length && i2 < uvCoordinates.length) {
        const uv0 = uvCoordinates[i0];
        const uv1 = uvCoordinates[i1];
        const uv2 = uvCoordinates[i2];
        
        // 转换UV坐标到画布坐标
        const x0 = offsetX + uv0.u * size;
        const y0 = offsetY + (1 - uv0.v) * size; // 翻转V坐标
        const x1 = offsetX + uv1.u * size;
        const y1 = offsetY + (1 - uv1.v) * size;
        const x2 = offsetX + uv2.u * size;
        const y2 = offsetY + (1 - uv2.v) * size;
        
        // 绘制填充三角形
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.closePath();
        
        // 渐变填充
        const centerX = (x0 + x1 + x2) / 3;
        const centerY = (y0 + y1 + y2) / 3;
        const gradient = ctx.createRadialGradient(centerX, centerY, 0, centerX, centerY, 20);
        gradient.addColorStop(0, `hsla(${200 + (i % 10) * 20}, 60%, 50%, 0.4)`);
        gradient.addColorStop(1, `hsla(${200 + (i % 10) * 20}, 60%, 30%, 0.2)`);
        
        ctx.fillStyle = gradient;
        ctx.fill();
        
        // 绘制边线
        if (showWireframe) {
          ctx.strokeStyle = `hsla(${200 + (i % 10) * 20}, 80%, 70%, 0.8)`;
          ctx.lineWidth = 0.5;
          ctx.stroke();
        }
      }
    }
    
    // 绘制UV边界轮廓
    drawUVBoundary(ctx, uvCoordinates, indices, offsetX, offsetY, size);
    
    ctx.restore();
  };

  // 绘制UV边界
  const drawUVBoundary = (
    ctx: CanvasRenderingContext2D,
    uvCoordinates: {u: number, v: number}[],
    indices: number[],
    offsetX: number,
    offsetY: number,
    size: number
  ) => {
    // 找到边界边缘
    const edgeCount = new Map<string, number>();
    const edgePoints = new Map<string, {p1: {u: number, v: number}, p2: {u: number, v: number}}>();
    
    // 统计边的使用次数
    for (let i = 0; i < indices.length; i += 3) {
      const i0 = indices[i];
      const i1 = indices[i + 1];
      const i2 = indices[i + 2];
      
      if (i0 < uvCoordinates.length && i1 < uvCoordinates.length && i2 < uvCoordinates.length) {
        const edges = [
          { p1: uvCoordinates[i0], p2: uvCoordinates[i1] },
          { p1: uvCoordinates[i1], p2: uvCoordinates[i2] },
          { p1: uvCoordinates[i2], p2: uvCoordinates[i0] }
        ];
        
        edges.forEach(edge => {
          const edgeKey = `${Math.min(edge.p1.u, edge.p2.u).toFixed(6)},${Math.min(edge.p1.v, edge.p2.v).toFixed(6)}-${Math.max(edge.p1.u, edge.p2.u).toFixed(6)},${Math.max(edge.p1.v, edge.p2.v).toFixed(6)}`;
          
          edgeCount.set(edgeKey, (edgeCount.get(edgeKey) || 0) + 1);
          edgePoints.set(edgeKey, edge);
        });
      }
    }
    
    // 绘制边界边（使用次数为1的边）
    ctx.strokeStyle = '#52c41a';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#52c41a';
    ctx.shadowBlur = 5;
    
    let boundaryEdges = 0;
    edgeCount.forEach((count, edgeKey) => {
      if (count === 1) {
        const edge = edgePoints.get(edgeKey);
        if (edge) {
          const x1 = offsetX + edge.p1.u * size;
          const y1 = offsetY + (1 - edge.p1.v) * size;
          const x2 = offsetX + edge.p2.u * size;
          const y2 = offsetY + (1 - edge.p2.v) * size;
          
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.stroke();
          
          boundaryEdges++;
        }
      }
    });
    
    ctx.shadowBlur = 0;
    
    console.log(`绘制了 ${boundaryEdges} 条边界边`);
  };

  // 绘制贴图覆盖层
  const drawTextureOverlay = (ctx: CanvasRenderingContext2D, offsetX: number, offsetY: number, size: number) => {
    if (!activeTexture || !textureImageRef) return;
    
    const rect = getTextureRect(offsetX, offsetY, size);
    
    ctx.save();
    
    // 设置透明度
    ctx.globalAlpha = 0.8;
    
    // 应用旋转
    if (textureTransform.rotation !== 0) {
      const centerX = rect.x + rect.width / 2;
      const centerY = rect.y + rect.height / 2;
      ctx.translate(centerX, centerY);
      ctx.rotate((textureTransform.rotation * Math.PI) / 180);
      ctx.translate(-centerX, -centerY);
    }
    
    // 绘制真实贴图
    ctx.drawImage(
      textureImageRef,
      rect.x,
      rect.y,
      rect.width,
      rect.height
    );
    
    ctx.restore();
    
    // 绘制控制边框和控制点
    if (textureMode !== 'none' || isTextureHovered) {
      drawTextureControls(ctx, rect);
    }
    
    // 绘制贴图信息标签
    drawTextureLabel(ctx, rect);
  };

  // 绘制贴图控制点
  const drawTextureControls = (ctx: CanvasRenderingContext2D, rect: {x: number, y: number, width: number, height: number}) => {
    ctx.save();
    
    // 绘制边框
    ctx.strokeStyle = textureMode === 'move' ? '#ff4d4f' : '#52c41a';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);
    ctx.setLineDash([]);
    
    // 绘制控制点
    const handleSize = 12;
    const handles = [
      { x: rect.x + rect.width, y: rect.y + rect.height }, // 右下角 - 缩放
      { x: rect.x, y: rect.y }, // 左上角
      { x: rect.x + rect.width, y: rect.y }, // 右上角
      { x: rect.x, y: rect.y + rect.height }, // 左下角
    ];
    
    ctx.fillStyle = '#52c41a';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    
    handles.forEach((handle, index) => {
      ctx.beginPath();
      if (index === 0) {
        // 右下角特殊样式 - 缩放控制点
        ctx.fillStyle = '#faad14';
        ctx.fillRect(handle.x - handleSize/2, handle.y - handleSize/2, handleSize, handleSize);
        ctx.strokeRect(handle.x - handleSize/2, handle.y - handleSize/2, handleSize, handleSize);
      } else {
        ctx.fillStyle = '#52c41a';
        ctx.arc(handle.x, handle.y, handleSize/2, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
      }
    });
    
    // 中心旋转控制点
    const centerX = rect.x + rect.width / 2;
    const centerY = rect.y + rect.height / 2;
    ctx.fillStyle = textureMode === 'rotate' ? '#ff4d4f' : '#1890ff';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(centerX, centerY, 8, 0, 2 * Math.PI);
    ctx.fill();
    ctx.stroke();
    
    // 旋转指示器
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(centerX, centerY);
    ctx.lineTo(centerX + 12, centerY - 8);
    ctx.stroke();
    
    ctx.restore();
  };

  // 绘制贴图标签
  const drawTextureLabel = (ctx: CanvasRenderingContext2D, rect: {x: number, y: number, width: number, height: number}) => {
    if (!activeTexture) return;
    
    ctx.save();
    
    // 背景
    const labelHeight = 24;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
    ctx.fillRect(rect.x, rect.y - labelHeight, rect.width, labelHeight);
    
    // 文字
    ctx.fillStyle = '#ffffff';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(
      `${activeTexture.originalName} (${(textureTransform.scale * 100).toFixed(0)}%)`,
      rect.x + rect.width / 2,
      rect.y - 6
    );
    
    ctx.restore();
  };

  // 绘制帮助文本
  const drawHelpText = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.fillStyle = '#666666';
    ctx.font = '16px sans-serif';
    ctx.textAlign = 'center';
    
    if (!selectedMesh) {
      ctx.fillText('🎯 请先选择一个网格节点', width / 2, height / 2 - 30);
      ctx.fillText('📐 然后查看UV展开图', width / 2, height / 2);
      ctx.fillText('💡 左侧节点树中选择带有mesh的节点', width / 2, height / 2 + 30);
    } else if (!currentPrimitive?.uvCoordinates) {
      ctx.fillText('❌ 当前网格没有UV坐标数据', width / 2, height / 2 - 15);
      ctx.fillText('🔄 请选择其他网格或图元', width / 2, height / 2 + 15);
    }
  };

  // 绘制蒙版
  const drawMask = (ctx: CanvasRenderingContext2D, path: {x: number, y: number}[]) => {
    if (path.length < 2) return;

    ctx.strokeStyle = '#ff4d4f';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 4]);
    
    ctx.beginPath();
    path.forEach((point, index) => {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });
    
    if (path.length > 2) {
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 77, 79, 0.1)';
      ctx.fill();
    }
    
    ctx.stroke();
    ctx.setLineDash([]);
    
    // 控制点
    ctx.fillStyle = '#ff4d4f';
    path.forEach(point => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 4, 0, 2 * Math.PI);
      ctx.fill();
    });
  };

  // 鼠标事件处理
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // 计算UV区域
    const uvSize = Math.min(canvas.width, canvas.height) - 80;
    const offsetX = (canvas.width - uvSize) / 2 + panOffset.x;
    const offsetY = (canvas.height - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;
    
    // 检查是否在贴图控制点上
    const controlPoint = getTextureControlPoint(x, y, offsetX, offsetY, scaledSize);
    
    if (isDrawingMask) {
      // 蒙版绘制模式
      if (maskPath.length === 0) {
        setMaskPath([{ x, y }]);
      } else {
        setMaskPath(prev => [...prev, { x, y }]);
      }
    } else if (controlPoint) {
      // 贴图控制点交互
      setTextureMode(controlPoint as 'move' | 'resize');
      setIsDragging(true);
      setDragStart({ x, y });
    } else if (isMouseInTextureArea(x, y, offsetX, offsetY, scaledSize)) {
      // 贴图拖拽
      setTextureMode('move');
      setIsDragging(true);
      setDragStart({ x, y });
    } else {
      // 视图拖拽
      setTextureMode('none');
      setIsDragging(true);
      setDragStart({ x, y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // 计算UV区域
    const uvSize = Math.min(canvas.width, canvas.height) - 80;
    const offsetX = (canvas.width - uvSize) / 2 + panOffset.x;
    const offsetY = (canvas.height - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;
    
    // 更新悬停状态
    setIsTextureHovered(isMouseInTextureArea(x, y, offsetX, offsetY, scaledSize));
    
    if (isDragging && dragStart) {
      const deltaX = x - dragStart.x;
      const deltaY = y - dragStart.y;
      
      if (textureMode === 'move') {
        // 移动贴图
        setTextureTransform(prev => ({
          ...prev,
          x: prev.x + deltaX,
          y: prev.y + deltaY
        }));
      } else if (textureMode === 'resize') {
        // 缩放贴图
        const scaleChange = deltaX * 0.01;
        setTextureTransform(prev => ({
          ...prev,
          scale: Math.max(0.1, Math.min(3, prev.scale + scaleChange))
        }));
      } else if (textureMode === 'rotate') {
        // 旋转贴图
        const centerX = rect.x + rect.width / 2;
        const centerY = rect.y + rect.height / 2;
        const angle1 = Math.atan2(dragStart.y - centerY, dragStart.x - centerX);
        const angle2 = Math.atan2(y - centerY, x - centerX);
        let rotationDiff = (angle2 - angle1) * 180 / Math.PI;
        
        setTextureTransform(prev => ({
          ...prev,
          rotation: (prev.rotation + rotationDiff) % 360
        }));
      } else {
        // 视图平移
        setPanOffset(prev => ({
          x: prev.x + deltaX,
          y: prev.y + deltaY
        }));
      }
      
      setDragStart({ x, y });
    }
  };

  const handleMouseUp = () => {
    if (textureMode !== 'none') {
      console.log('贴图变换完成:', textureTransform);
    }
    setIsDragging(false);
    setDragStart(null);
    setTextureMode('none');
  };

  // 滚轮事件处理 - 贴图旋转
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!activeTexture || !textureImageRef) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // 计算UV区域
    const uvSize = Math.min(canvas.width, canvas.height) - 80;
    const offsetX = (canvas.width - uvSize) / 2 + panOffset.x;
    const offsetY = (canvas.height - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;
    
    if (isMouseInTextureArea(x, y, offsetX, offsetY, scaledSize)) {
      e.preventDefault();
      
      if (e.ctrlKey || e.metaKey) {
        // Ctrl+滚轮：缩放贴图
        const scaleChange = e.deltaY > 0 ? -0.1 : 0.1;
        setTextureTransform(prev => ({
          ...prev,
          scale: Math.max(0.1, Math.min(3, prev.scale + scaleChange))
        }));
      } else {
        // 普通滚轮：旋转贴图
        const rotationChange = e.deltaY > 0 ? 15 : -15;
        setTextureTransform(prev => ({
          ...prev,
          rotation: (prev.rotation + rotationChange) % 360
        }));
      }
    }
  };

  // 应用贴图
  const applyTexture = () => {
    if (!activeTexture || !selectedNode || maskPath.length < 3) {
      message.error('请先选择贴图、选择节点并绘制蒙版区域');
      return;
    }
    
    const centerX = maskPath.reduce((sum, p) => sum + p.x, 0) / maskPath.length;
    const centerY = maskPath.reduce((sum, p) => sum + p.y, 0) / maskPath.length;
    
    dispatch(applyTextureToMask({
      textureId: activeTexture.id,
      maskId: `mask_${Date.now()}`,
      position: { x: centerX, y: centerY }
    }));
    
    message.success('贴图已应用到UV区域！');
    setMaskPath([]);
  };

  // 重置视图
  const resetView = () => {
    setZoom(100);
    setPanOffset({ x: 0, y: 0 });
    message.info('视图已重置');
  };

  // 重新绘制
  useEffect(() => {
    drawUVEditor();
  }, [drawUVEditor]);

  // 获取当前蒙版
  const activeMask = regions.find(r => r.id === activeRegionId);
  
  // 蒙版工具配置
  const maskTools = [
    { key: 'rectangle', label: '矩形', icon: <BorderOutlined /> },
    { key: 'circle', label: '圆形', icon: <RadiusSettingOutlined /> },
    { key: 'freehand', label: '画笔', icon: <EditOutlined /> }
  ];

  return (
    <Card 
      title="🎨 UV展开编辑器" 
      size="small"
      style={{ background: '#404040', borderColor: '#555555' }}
      headStyle={{ color: '#ffffff', borderBottom: '1px solid #555555' }}
      bodyStyle={{ padding: '12px' }}
    >
      {/* 编辑模式切换 */}
      <div style={{ marginBottom: '16px' }}>
        <Text style={{ color: '#cccccc', fontSize: '14px', fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>
          编辑模式:
        </Text>
        <Segmented 
          size="small"
          value={editMode}
          onChange={(value) => setEditMode(value as 'texture' | 'mask')}
          options={[
            { label: '🖼️ 贴图编辑', value: 'texture' },
            { label: '🎭 蒙版编辑', value: 'mask' }
          ]}
          style={{ background: '#3c3c3c' }}
        />
      </div>

      {/* 控制面板 */}
      <div style={{ marginBottom: '12px' }}>
        {/* 根据编辑模式显示不同的控制按钮 */}
        {editMode === 'texture' ? (
          // 贴图编辑模式按钮
          <Space split={<Divider type="vertical" />} wrap style={{ marginBottom: '8px', width: '100%' }}>
            <Upload {...uploadProps}>
              <Button
                type="primary"
                size="small"
                icon={<CloudUploadOutlined />}
              >
                上传贴图
              </Button>
            </Upload>
            
            <Button
              type={isDrawingMask ? 'primary' : 'default'}
              size="small"
              icon={<EditOutlined />}
              onClick={() => setIsDrawingMask(!isDrawingMask)}
              disabled={!selectedMesh || !currentPrimitive?.uvCoordinates}
            >
              {isDrawingMask ? '完成蒙版' : '绘制蒙版'}
            </Button>
            
            <Button
              type={showWireframe ? 'primary' : 'default'}
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setShowWireframe(!showWireframe)}
            >
              线框
            </Button>
            
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={resetView}
            >
              重置视图
            </Button>
            
            <Button
              type="primary"
              size="small"
              onClick={applyTexture}
              disabled={!activeTexture || !selectedMesh || maskPath.length < 3}
            >
              应用贴图
            </Button>
          </Space>
        ) : (
          // 蒙版编辑模式按钮
          <Space split={<Divider type="vertical" />} wrap style={{ marginBottom: '8px', width: '100%' }}>
            {/* 蒙版工具选择 */}
            <Text style={{ color: '#cccccc', fontSize: '12px' }}>工具:</Text>
            {maskTools.map(tool => (
              <Button
                key={tool.key}
                type={currentTool === tool.key ? 'primary' : 'default'}
                size="small"
                icon={tool.icon}
                onClick={() => dispatch(setCurrentTool(tool.key as any))}
                disabled={isEditing}
                title={tool.label}
              />
            ))}
            
            <Button 
              type="primary" 
              size="small" 
              icon={<PlusOutlined />}
              disabled={isEditing}
              title="新建蒙版"
            >
              新建
            </Button>
            
            <Button 
              danger 
              size="small" 
              icon={<DeleteOutlined />}
              disabled={!activeMask || isEditing}
              onClick={() => activeMask && dispatch(deleteMask(activeMask.id))}
              title="删除当前蒙版"
            />
            
            <Button 
              size="small" 
              icon={<ClearOutlined />}
              disabled={regions.length === 0 || isEditing}
              onClick={() => dispatch(clearAllMasks())}
              title="清除所有蒙版"
            />
            
            <Button
              type={showWireframe ? 'primary' : 'default'}
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setShowWireframe(!showWireframe)}
              title="显示线框"
            />
          </Space>
        )}
        
        {/* 第二行：贴图编辑专用按钮 */}
        {editMode === 'texture' && activeTexture && textureImageRef && (
          <Space style={{ width: '100%', justifyContent: 'center', marginTop: '8px' }}>
            <Button
              type={textureMode === 'move' ? 'primary' : 'default'}
              size="small"
              icon={<DragOutlined />}
              onClick={() => setTextureMode(textureMode === 'move' ? 'none' : 'move')}
              title="拖拽移动贴图"
            />
            <Button
              type={textureMode === 'resize' ? 'primary' : 'default'}
              size="small"
              icon={<FullscreenOutlined />}
              onClick={() => setTextureMode(textureMode === 'resize' ? 'none' : 'resize')}
              title="拖拽缩放贴图"
            />
            <Button
              type={textureMode === 'rotate' ? 'primary' : 'default'}
              size="small"
              icon={<RotateLeftOutlined />}
              onClick={() => setTextureMode(textureMode === 'rotate' ? 'none' : 'rotate')}
              title="拖拽旋转贴图"
            />
            <Button
              size="small"
              onClick={() => {
                setTextureTransform(prev => ({ ...prev, scale: 1, x: 0, y: 0, rotation: 0 }));
                message.info('贴图已重置');
              }}
              title="重置贴图变换"
            >
              重置贴图
            </Button>
          </Space>
        )}
        
        {/* 蒙版编辑模式：显示当前蒙版信息和蒙版列表 */}
        {editMode === 'mask' && (
          <div style={{ marginTop: '8px' }}>
            {/* 当前蒙版信息 */}
            {activeMask && (
              <div style={{ 
                background: '#3c3c3c', 
                padding: '8px', 
                borderRadius: '4px',
                marginBottom: '8px' 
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
            
            {/* 蒙版列表 */}
            {regions.length > 0 && (
              <div>
                <Text style={{ color: '#cccccc', fontSize: '12px', display: 'block', marginBottom: '8px' }}>
                  蒙版列表 ({regions.length} 个):
                </Text>
                <List
                  size="small"
                  dataSource={regions.slice(0, 3)} 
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
                {regions.length > 3 && (
                  <Text style={{ color: '#888888', fontSize: '11px', fontStyle: 'italic' }}>
                    +{regions.length - 3} 个更多蒙版...
                  </Text>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 图元选择 */}
      {selectedMesh && selectedMesh.primitives.length > 1 && (
        <div style={{ marginBottom: '12px' }}>
          <Text style={{ color: '#cccccc', fontSize: '12px', marginRight: '8px' }}>
            图元选择:
          </Text>
          <Select
            size="small"
            value={selectedPrimitive}
            onChange={setSelectedPrimitive}
            style={{ width: 150 }}
          >
            {selectedMesh.primitives.map((primitive, index) => (
              <Option key={index} value={index}>
                图元 {index + 1} ({primitive.vertexCount} 顶点)
              </Option>
            ))}
          </Select>
        </div>
      )}

      {/* 缩放控制 */}
      <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ZoomOutOutlined style={{ color: '#888888' }} />
        <Slider
          style={{ flex: 1 }}
          min={50}
          max={300}
          value={zoom}
          onChange={setZoom}
          tooltip={{ formatter: (value) => `${value}%` }}
        />
        <ZoomInOutlined style={{ color: '#888888' }} />
        <span style={{ color: '#cccccc', fontSize: '12px', minWidth: '40px' }}>
          {zoom}%
        </span>
      </div>

      {/* 当前编辑信息 */}
      {selectedNode && (
        <div style={{ marginBottom: '12px', padding: '8px', background: '#333333', borderRadius: '4px' }}>
          <div style={{ color: '#1890ff', fontSize: '12px' }}>
            📝 当前节点: {selectedNode.name}
          </div>
          {selectedMesh && (
            <div style={{ color: '#888888', fontSize: '11px' }}>
              网格: {selectedMesh.name} | 图元: {selectedMesh.primitives.length}
            </div>
          )}
          {currentPrimitive && (
            <div style={{ color: '#52c41a', fontSize: '11px' }}>
              UV坐标: {currentPrimitive.uvCoordinates?.length || 0} 个 | 
              三角形: {currentPrimitive.indices ? Math.floor(currentPrimitive.indices.length / 3) : 0} 个
            </div>
          )}
        </div>
      )}

      {/* UV画布 */}
      <canvas
        ref={canvasRef}
        width={400}
        height={400}
        style={{
          width: '100%',
          height: '400px',
          border: '2px solid #555555',
          borderRadius: '4px',
          cursor: isDrawingMask ? 'crosshair' : isDragging ? 'grabbing' : 'grab',
          background: '#1a1a1a'
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      />

      {/* 应用贴图列表 */}
      {appliedTextures.length > 0 && (
        <div style={{ marginTop: '12px' }}>
          <Text style={{ color: '#ffffff', fontSize: '12px', display: 'block', marginBottom: '8px' }}>
            已应用贴图: {appliedTextures.length} 个
          </Text>
          {appliedTextures.slice(0, 3).map((applied) => {
            const texture = uploadedTextures.find(t => t.id === applied.textureId);
            return (
              <div key={applied.id} style={{ 
                padding: '4px 8px', 
                background: '#333333', 
                borderRadius: '4px', 
                marginBottom: '4px',
                fontSize: '11px',
                color: '#cccccc'
              }}>
                📌 {texture?.originalName || '未知贴图'}
              </div>
            );
          })}
        </div>
      )}

      {/* 操作提示 */}
      <div style={{ marginTop: '12px', fontSize: '11px', color: '#666666' }}>
        💡 操作指南：
        <div style={{ marginTop: '4px', lineHeight: '1.4' }}>
          • 📐 彩色区域 = 3D模型UV展开图<br/>
          • ☁️ 点击"上传贴图"按钮上传图片<br/>
          • 🖱️ 点击图标按钮进入对应编辑模式<br/>
          • 🔄 旋转模式：拖拽蓝色中心点<br/>
          • 📏 缩放模式：拖拽黄色角点<br/>
          • ✋ 移动模式：直接拖拽贴图
        </div>
      </div>
    </Card>
  );
};

export default UVEditorSection;