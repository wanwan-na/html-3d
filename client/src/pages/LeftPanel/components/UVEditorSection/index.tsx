import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Card, Button, Divider, Space, Slider, message, Typography, Select, Upload, Segmented, Tag, List, Switch } from 'antd';
import { ZoomInOutlined, ZoomOutOutlined, ReloadOutlined, EditOutlined, SaveOutlined, EyeOutlined, CloudUploadOutlined, DragOutlined, RotateLeftOutlined, FullscreenOutlined, BorderOutlined, RadiusSettingOutlined, PlusOutlined, DeleteOutlined, ClearOutlined, SearchOutlined } from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { applyTextureToMask, addUploadedTexture, selectTexture, setUploading, setUploadError, updateAppliedTexture } from '@store/slices/textureSlice';
import { setCurrentTool, selectMask, deleteMask, clearAllMasks, startCreatingMask, finishCreatingMask, updateCreatingMask, cancelCreatingMask } from '@store/slices/maskSlice';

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

  // 预览模式状态
  const [isPreviewMode, setIsPreviewMode] = useState(false);
  
  // 实时预览状态
  const [realtimePreview, setRealtimePreview] = useState(true);

  // 切换到蒙版编辑模式时自动清理之前的蒙版
  const handleModeChange = (mode: 'texture' | 'mask') => {
    if (mode === 'mask' && regions.length > 0) {
      dispatch(clearAllMasks());
      message.info('已清除之前的蒙版，可以重新绘制');
    }
    setEditMode(mode);
    // 切换模式时退出预览模式
    setIsPreviewMode(false);
  };

  // 状态管理
  const [zoom, setZoom] = useState(100);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isDrawingMask, setIsDrawingMask] = useState(false);
  const [maskPath, setMaskPath] = useState<{x: number, y: number}[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{x: number, y: number} | null>(null);
  // 使用ref优化拖拽性能
  const dragStartRef = useRef<{x: number, y: number} | null>(null);
  const [showWireframe, setShowWireframe] = useState(true);
  const [selectedPrimitive, setSelectedPrimitive] = useState<number>(0);

  // 性能优化：使用RAF节流重绘
  const animationFrameRef = useRef<number | null>(null);
  const needsRedraw = useRef(false);

  // 蒙版绘制状态 - 使用UV相对坐标
  const [maskStartPoint, setMaskStartPoint] = useState<{u: number, v: number} | null>(null);
  const [currentMaskShape, setCurrentMaskShape] = useState<{
    type: 'rectangle' | 'circle' | 'freehand';
    points: {u: number, v: number}[];
    startPoint?: {u: number, v: number};
    endPoint?: {u: number, v: number};
  } | null>(null);
  const [maskPathUV, setMaskPathUV] = useState<{u: number, v: number}[]>([]);  // UV坐标存储

  // 贴图交互状态
  const [textureMode, setTextureMode] = useState<'none' | 'move' | 'resize' | 'rotate'>('none');
  const [textureTransform, setTextureTransform] = useState({
    // 基于蒙版区域的相对坐标 (-1 到 1，中心为0,0)
    maskRelativeX: 0,  // 蒙版区域内的相对X位置
    maskRelativeY: 0,  // 蒙版区域内的相对Y位置
    scale: 1,         // 相对于蒙版区域大小的缩放比例
    rotation: 0,      // 旋转角度（度）
    // 保留旧的属性以兼容没有蒙版的情况
    x: 0,
    y: 0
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

          // 如果存在蒙版，自动将贴图定位到蒙版中心并缩放适配
          if (regions.length > 0) {
            setTimeout(() => {
              autoPositionTextureToMask(textureFile);
            }, 100); // 短暂延迟确保贴图加载完成
          }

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

  // 计算贴图区域 - 基于蒙版区域坐标系
  const getTextureRect = (offsetX: number, offsetY: number, size: number) => {
    // 如果没有蒙版，回退到中心位置
    if (regions.length === 0) {
      const textureSize = size * 0.6 * textureTransform.scale;
      const textureX = offsetX + size / 2 - textureSize / 2;
      const textureY = offsetY + size / 2 - textureSize / 2;

      return {
        x: textureX,
        y: textureY,
        width: textureSize,
        height: textureSize
      };
    }

    // 使用第一个蒙版区域作为参考
    const maskRegion = regions[0];
    if (!maskRegion.uvMapping) {
      return { x: 0, y: 0, width: 0, height: 0 };
    }

    // 计算蒙版区域的屏幕坐标
    const maskUV = maskRegion.uvMapping;
    const maskTopLeft = uvToScreenCoordinates(
      Math.min(maskUV.u1, maskUV.u2),
      Math.max(maskUV.v1, maskUV.v2)  // 注意V坐标翻转
    );
    const maskBottomRight = uvToScreenCoordinates(
      Math.max(maskUV.u1, maskUV.u2),
      Math.min(maskUV.v1, maskUV.v2)
    );

    // 蒙版区域的屏幕尺寸和中心
    const maskWidth = maskBottomRight.x - maskTopLeft.x;
    const maskHeight = maskBottomRight.y - maskTopLeft.y;
    const maskCenterX = maskTopLeft.x + maskWidth / 2;
    const maskCenterY = maskTopLeft.y + maskHeight / 2;

    // 贴图大小相对于蒙版区域（取蒙版宽高的较小值作为基准）
    const maskBaseSize = Math.min(maskWidth, maskHeight);
    const textureSize = maskBaseSize * 1 * textureTransform.scale; // 调整为80%的蒙版大小

    // 基于蒙版中心的贴图位置
    // maskRelativeX 和 maskRelativeY 范围是 -1 到 1
    // 0,0 表示蒙版中心，1 表示蒙版边缘
    const textureX = maskCenterX + (textureTransform.maskRelativeX * maskWidth / 2) - textureSize / 2;
    const textureY = maskCenterY + (textureTransform.maskRelativeY * maskHeight / 2) - textureSize / 2;

    return {
      x: textureX,
      y: textureY,
      width: textureSize,
      height: textureSize,
      maskCenterX,  // 蒙版中心X坐标（用于旋转）
      maskCenterY   // 蒙版中心Y坐标（用于旋转）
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

  // 设置高DPI画布
  const setupHighDPICanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;

    // 设置实际像素尺寸（高DPI）
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    // 缩放上下文以匹配设备像素比
    ctx.scale(dpr, dpr);

    // 设置CSS尺寸
    canvas.style.width = rect.width + 'px';
    canvas.style.height = rect.height + 'px';
  }, []);

  // 绘制UV编辑器
  const drawUVEditor = useCallback(() => {
    console.log('🎨 drawUVEditor被调用', { selectedMesh: selectedMesh?.name, currentPrimitive: currentPrimitive?.uvCoordinates?.length });
    const canvas = canvasRef.current;
    if (!canvas) {
      console.warn('⚠️ canvas未找到');
      return;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      console.warn('⚠️ canvas context未找到');
      return;
    }

    // 获取显示尺寸（CSS像素）
    const rect = canvas.getBoundingClientRect();
    const displayWidth = rect.width;
    const displayHeight = rect.height;

    // 清空画布
    ctx.clearRect(0, 0, displayWidth, displayHeight);

    // 绘制背景
    drawBackground(ctx, displayWidth, displayHeight);

    // 计算UV区域（使用显示尺寸）
    const uvSize = Math.min(displayWidth, displayHeight) - 80;
    const offsetX = (displayWidth - uvSize) / 2 + panOffset.x;
    const offsetY = (displayHeight - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;

    // 绘制UV边界框和网格
    drawUVFrame(ctx, offsetX, offsetY, scaledSize);

    if (!selectedMesh || !currentPrimitive) {
      console.log('ℹ️ 没有选中的mesh或primitive，显示帮助文本');
      drawHelpText(ctx, displayWidth, displayHeight);
      return;
    }

    console.log('🎯 开始绘制UV展开图', {
      meshName: selectedMesh.name,
      uvCoordinatesLength: currentPrimitive.uvCoordinates?.length,
      indicesLength: currentPrimitive.indices?.length
    });

    // 绘制真实UV展开图
    drawRealUVLayout(ctx, offsetX, offsetY, scaledSize);

    // 绘制蒙版区域（将UV坐标转换为屏幕坐标）
    if (maskPathUV.length > 0) {
      const screenPath = maskPathUV.map(uvPoint => uvToScreenCoordinates(uvPoint.u, uvPoint.v));
      drawMask(ctx, screenPath);
    }

    // 绘制正在绘制的蒙版预览
    if (currentMaskShape) {
      drawMaskPreview(ctx, currentMaskShape);
    }

    // 绘制应用的贴图
    if (activeTexture) {
      drawTextureOverlay(ctx, offsetX, offsetY, scaledSize);
    }

  }, [selectedMesh, currentPrimitive, zoom, panOffset, activeTexture, maskPath, maskPathUV, showWireframe, currentMaskShape, textureTransform, selectedNode, nodes, meshes, selectedNodeId, selectedPrimitive]);

  // RAF节流重绘函数
  const requestRedraw = useCallback(() => {
    if (needsRedraw.current) return; // 已经有pending的重绘请求

    needsRedraw.current = true;
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    animationFrameRef.current = requestAnimationFrame(() => {
      needsRedraw.current = false;
      drawUVEditor();
    });
  }, [drawUVEditor]);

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
      // 使用蒙版中心作为旋转中心
      const centerX = rect.maskCenterX || rect.x + rect.width / 2;
      const centerY = rect.maskCenterY || rect.y + rect.height / 2;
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

  // 绘制蒙版预览
  const drawMaskPreview = (ctx: CanvasRenderingContext2D, maskShape: {
    type: 'rectangle' | 'circle' | 'freehand';
    points: {u: number, v: number}[];
    startPoint?: {u: number, v: number};
    endPoint?: {u: number, v: number};
  }) => {
    ctx.save();
    ctx.strokeStyle = '#1890ff';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.fillStyle = 'rgba(24, 144, 255, 0.1)';

    if (maskShape.type === 'freehand') {
      // 画笔预览（将UV坐标转换为屏幕坐标）
      if (maskShape.points.length < 2) return;

      ctx.beginPath();
      maskShape.points.forEach((uvPoint, index) => {
        const screenPoint = uvToScreenCoordinates(uvPoint.u, uvPoint.v);
        if (index === 0) {
          ctx.moveTo(screenPoint.x, screenPoint.y);
        } else {
          ctx.lineTo(screenPoint.x, screenPoint.y);
        }
      });
      ctx.stroke();
    } else if (maskShape.type === 'rectangle' && maskShape.startPoint && maskShape.endPoint) {
      // 矩形预览
      const startScreen = uvToScreenCoordinates(maskShape.startPoint.u, maskShape.startPoint.v);
      const endScreen = uvToScreenCoordinates(maskShape.endPoint.u, maskShape.endPoint.v);
      const width = endScreen.x - startScreen.x;
      const height = endScreen.y - startScreen.y;

      ctx.fillRect(startScreen.x, startScreen.y, width, height);
      ctx.strokeRect(startScreen.x, startScreen.y, width, height);
    } else if (maskShape.type === 'circle' && maskShape.startPoint && maskShape.endPoint) {
      // 圆形预览
      const centerScreen = uvToScreenCoordinates(maskShape.startPoint.u, maskShape.startPoint.v);
      const endScreen = uvToScreenCoordinates(maskShape.endPoint.u, maskShape.endPoint.v);
      const radius = Math.sqrt(
        Math.pow(endScreen.x - centerScreen.x, 2) +
        Math.pow(endScreen.y - centerScreen.y, 2)
      );

      ctx.beginPath();
      ctx.arc(centerScreen.x, centerScreen.y, radius, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  };

  // 获取正确的鼠标坐标（修复坐标偏移问题）
  const getMouseCoordinates = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    // 使用CSS像素坐标，不需要考虑devicePixelRatio
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    return { x, y };
  };

  // 坐标转换函数：屏幕坐标 <-> UV相对坐标
  const screenToUVCoordinates = (screenX: number, screenY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { u: 0, v: 0 };

    const rect = canvas.getBoundingClientRect();
    const displayWidth = rect.width;
    const displayHeight = rect.height;
    const uvSize = Math.min(displayWidth, displayHeight) - 80;
    const offsetX = (displayWidth - uvSize) / 2 + panOffset.x;
    const offsetY = (displayHeight - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;

    // 转换为UV空间坐标 (0-1)
    const u = (screenX - offsetX) / scaledSize;
    const v = 1 - (screenY - offsetY) / scaledSize; // 翻转V坐标

    return { u, v };
  };

  const uvToScreenCoordinates = (u: number, v: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    const displayWidth = rect.width;
    const displayHeight = rect.height;
    const uvSize = Math.min(displayWidth, displayHeight) - 80;
    const offsetX = (displayWidth - uvSize) / 2 + panOffset.x;
    const offsetY = (displayHeight - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;

    // 从UV空间转换为屏幕坐标
    const x = offsetX + u * scaledSize;
    const y = offsetY + (1 - v) * scaledSize; // 翻转V坐标

    return { x, y };
  };

  // 鼠标事件处理
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const { x, y } = getMouseCoordinates(e);

    // 计算UV区域（使用显示尺寸）
    const rect = canvas.getBoundingClientRect();
    const displayWidth = rect.width;
    const displayHeight = rect.height;
    const uvSize = Math.min(displayWidth, displayHeight) - 80;
    const offsetX = (displayWidth - uvSize) / 2 + panOffset.x;
    const offsetY = (displayHeight - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;

    // 检查是否在贴图控制点上
    const controlPoint = getTextureControlPoint(x, y, offsetX, offsetY, scaledSize);

    // 预览模式：只允许视图拖拽
    if (isPreviewMode) {
      setTextureMode('none');
      setIsDragging(true);
      setDragStart({ x, y });
      dragStartRef.current = { x, y };
    }
    // 蒙版编辑模式下的绘制逻辑
    else if (editMode === 'mask' && currentTool) {
      startMaskDrawing(x, y);
    } else if (controlPoint) {
      // 贴图控制点交互
      setTextureMode(controlPoint as 'move' | 'resize');
      setIsDragging(true);
      setDragStart({ x, y });
      dragStartRef.current = { x, y };
    } else if (isMouseInTextureArea(x, y, offsetX, offsetY, scaledSize)) {
      // 贴图拖拽
      setTextureMode('move');
      setIsDragging(true);
      setDragStart({ x, y });
      dragStartRef.current = { x, y };
    } else {
      // 视图拖拽
      setTextureMode('none');
      setIsDragging(true);
      setDragStart({ x, y });
      dragStartRef.current = { x, y };
    }
  };

  // 检测贴图是否在蒙版区域内（适配新的相对坐标系统）
  const isTextureWithinMaskBounds = (maskRelativeX: number, maskRelativeY: number, scale: number): boolean => {
    if (regions.length === 0) {
      console.warn('没有蒙版区域，无法进行边界检测');
      return true; // 如果没有蒙版，允许移动（向前兼容）
    }

    // 检查贴图是否完全在至少一个蒙版区域内
    return regions.some(region => {
      const maskBounds = region.uvMapping;
      if (!maskBounds) return false;

      // 蒙版尺寸
      const maskWidth = Math.abs(maskBounds.u2 - maskBounds.u1);
      const maskHeight = Math.abs(maskBounds.v2 - maskBounds.v1);

      // 贴图在蒙版中的实际尺寸（相对于蒙版较小的一边）
      const maskBaseSize = Math.min(maskWidth, maskHeight);
      const textureSize = maskBaseSize * scale;

      // 将相对坐标转换为UV坐标中的偏移
      // maskRelativeX 和 maskRelativeY 范围是 -1 到 1
      // 0 表示蒙版中心
      const textureCenterX = (maskBounds.u1 + maskBounds.u2) / 2 + (maskRelativeX * maskWidth / 2);
      const textureCenterY = (maskBounds.v1 + maskBounds.v2) / 2 + (maskRelativeY * maskHeight / 2);

      // 贴图的UV边界
      const textureLeft = textureCenterX - textureSize / 2;
      const textureRight = textureCenterX + textureSize / 2;
      const textureTop = textureCenterY - textureSize / 2;
      const textureBottom = textureCenterY + textureSize / 2;

      // 蒙版边界
      const maskLeft = Math.min(maskBounds.u1, maskBounds.u2);
      const maskRight = Math.max(maskBounds.u1, maskBounds.u2);
      const maskTop = Math.min(maskBounds.v1, maskBounds.v2);
      const maskBottom = Math.max(maskBounds.v1, maskBounds.v2);

      // 检查贴图是否完全在蒙版内（预留1%的边距）
      const margin = 0.01;
      return textureLeft >= maskLeft + margin &&
             textureRight <= maskRight - margin &&
             textureTop >= maskTop + margin &&
             textureBottom <= maskBottom - margin;
    });
  };

  // 将贴图位置限制在蒙版边界内（适配相对坐标系统）
  const clampTextureToMaskBounds = (maskRelativeX: number, maskRelativeY: number): {maskRelativeX: number, maskRelativeY: number} => {
    if (regions.length === 0) {
      return { maskRelativeX, maskRelativeY };
    }

    // 在相对坐标系统中，边界就是 -1 到 1
    const clampedX = Math.max(-1, Math.min(1, maskRelativeX));
    const clampedY = Math.max(-1, Math.min(1, maskRelativeY));

    return { maskRelativeX: clampedX, maskRelativeY: clampedY };
  };

  // 开始蒙版绘制
  const startMaskDrawing = (x: number, y: number) => {
    if (!currentTool || !selectedMesh) return;

    // 转换为UV坐标
    const uvCoord = screenToUVCoordinates(x, y);
    setMaskStartPoint(uvCoord);
    setIsDrawingMask(true);

    // 调用Redux开始创建蒙版
    dispatch(startCreatingMask({
      meshId: selectedMesh.id,
      x: x, // 屏幕坐标
      y: y  // 屏幕坐标
    }));

    // 根据工具类型初始化蒙版形状（保持本地绘制状态）
    if (currentTool === 'freehand') {
      // 自由绘制：直接开始记录路径
      setCurrentMaskShape({
        type: 'freehand',
        points: [uvCoord]
      });
    } else {
      // 矩形和圆形：记录起始点
      setCurrentMaskShape({
        type: currentTool as 'rectangle' | 'circle',
        points: [],
        startPoint: uvCoord,
        endPoint: uvCoord
      });
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const { x, y } = getMouseCoordinates(e);

    // 计算UV区域（使用显示尺寸）
    const rect = canvas.getBoundingClientRect();
    const displayWidth = rect.width;
    const displayHeight = rect.height;
    const uvSize = Math.min(displayWidth, displayHeight) - 80;
    const offsetX = (displayWidth - uvSize) / 2 + panOffset.x;
    const offsetY = (displayHeight - uvSize) / 2 + panOffset.y;
    const scale = zoom / 100;
    const scaledSize = uvSize * scale;

    // 更新悬停状态
    setIsTextureHovered(isMouseInTextureArea(x, y, offsetX, offsetY, scaledSize));

    // 蒙版绘制中（预览模式下禁用）
    if (!isPreviewMode && isDrawingMask && currentMaskShape) {
      const uvCoord = screenToUVCoordinates(x, y);

      if (currentMaskShape.type === 'freehand') {
        // 自由绘制：添加新点
        setCurrentMaskShape(prev => prev ? {
          ...prev,
          points: [...prev.points, uvCoord]
        } : null);
      } else if (currentMaskShape.startPoint) {
        // 矩形和圆形：更新结束点
        setCurrentMaskShape(prev => prev ? {
          ...prev,
          endPoint: uvCoord
        } : null);
      }
    } else if (isDragging && dragStartRef.current) {
      const deltaX = x - dragStartRef.current.x;
      const deltaY = y - dragStartRef.current.y;

      if (textureMode === 'move') {
        // 移动贴图 - 使用蒙版相对坐标系统
        setTextureTransform(prev => {
          if (regions.length === 0) {
            // 没有蒙版时的传统模式（保持向后兼容）
            return {
              ...prev,
              x: prev.x + deltaX,
              y: prev.y + deltaY
            };
          }

          // 获取蒙版区域的屏幕尺寸
          const maskRegion = regions[0];
          if (!maskRegion.uvMapping) return prev;

          const maskUV = maskRegion.uvMapping;
          const maskTopLeft = uvToScreenCoordinates(
            Math.min(maskUV.u1, maskUV.u2),
            Math.max(maskUV.v1, maskUV.v2)
          );
          const maskBottomRight = uvToScreenCoordinates(
            Math.max(maskUV.u1, maskUV.u2),
            Math.min(maskUV.v1, maskUV.v2)
          );

          const maskWidth = maskBottomRight.x - maskTopLeft.x;
          const maskHeight = maskBottomRight.y - maskTopLeft.y;

          // 将屏幕像素变化转换为蒙版相对坐标变化 (-1 到 1)
          const relativeDeltaX = (deltaX / maskWidth) * 2;  // 乘以2因为范围是-1到1
          const relativeDeltaY = (deltaY / maskHeight) * 2;

          const newX = prev.maskRelativeX + relativeDeltaX;
          const newY = prev.maskRelativeY + relativeDeltaY;

          // 限制在蒙版区域内（-1 到 1，中心为0）
          const clampedX = Math.max(-1, Math.min(1, newX));
          const clampedY = Math.max(-1, Math.min(1, newY));

          console.log('🔒 贴图移动 (蒙版相对坐标):', {
            original: {maskRelativeX: newX, maskRelativeY: newY},
            clamped: {maskRelativeX: clampedX, maskRelativeY: clampedY},
            maskSize: { width: maskWidth, height: maskHeight },
            delta: { deltaX, deltaY, relativeDeltaX, relativeDeltaY }
          });

          return {
            ...prev,
            maskRelativeX: clampedX,
            maskRelativeY: clampedY
          };
        });
        // 使用RAF节流重绘
        requestRedraw();
      } else if (textureMode === 'resize') {
        // 缩放贴图 - 带边界检测
        const scaleChange = deltaX * 0.01;
        setTextureTransform(prev => {
          const newScale = Math.max(0.1, Math.min(3, prev.scale + scaleChange));

          // 如果有蒙版，检测缩放后是否还在边界内
          if (regions.length > 0) {
            const maskRegion = regions[0];
            if (maskRegion.uvMapping) {
              // 获取蒙版边界
              const maskUV = maskRegion.uvMapping;
              const maskLeft = Math.min(maskUV.u1, maskUV.u2);
              const maskRight = Math.max(maskUV.u1, maskUV.u2);
              const maskTop = Math.min(maskUV.v1, maskUV.v2);
              const maskBottom = Math.max(maskUV.v1, maskUV.v2);
              const maskWidth = maskRight - maskLeft;
              const maskHeight = maskBottom - maskTop;

              // 计算贴图在蒙版中的实际尺寸（相对于蒙版大小）
              const textureSizeInMask = Math.min(maskWidth, maskHeight) * newScale;

              // 检查缩放后的贴图是否会超出蒙版边界
              // 由于贴图位置是基于蒙版中心的相对坐标，我们需要计算实际边界
              const maxAllowedScale = Math.min(
                maskWidth / (Math.min(maskWidth, maskHeight) * 2), // 宽度限制
                maskHeight / (Math.min(maskWidth, maskHeight) * 2)  // 高度限制
              );

              if (newScale > maxAllowedScale) {
                console.log('🔒 贴图缩放超出蒙版边界，限制缩放:', {
                  newScale,
                  maxAllowedScale: maxAllowedScale * 0.95 // 预留5%边距
                });
                return { ...prev, scale: Math.max(prev.scale, maxAllowedScale * 0.95) };
              }

              console.log('✅ 贴图缩放在蒙版边界内');
            }
          }

          return {
            ...prev,
            scale: newScale
          };
        });
        requestRedraw();
      } else if (textureMode === 'rotate') {
        // 旋转贴图 - 使用蒙版中心作为旋转中心
        let centerX, centerY;

        if (regions.length > 0) {
          // 有蒙版时，使用蒙版中心作为旋转中心
          const maskRegion = regions[0];
          if (maskRegion.uvMapping) {
            const maskUV = maskRegion.uvMapping;
            const maskCenterU = (maskUV.u1 + maskUV.u2) / 2;
            const maskCenterV = (maskUV.v1 + maskUV.v2) / 2;
            const centerScreen = uvToScreenCoordinates(maskCenterU, maskCenterV);
            centerX = centerScreen.x;
            centerY = centerScreen.y;
          }
        }

        // 如果没有蒙版，使用贴图中心
        if (!centerX || !centerY) {
          centerX = rect.x + rect.width / 2;
          centerY = rect.y + rect.height / 2;
        }

        const angle1 = Math.atan2(dragStartRef.current.y - centerY, dragStartRef.current.x - centerX);
        const angle2 = Math.atan2(y - centerY, x - centerX);
        let rotationDiff = (angle2 - angle1) * 180 / Math.PI;

        setTextureTransform(prev => ({
          ...prev,
          rotation: (prev.rotation + rotationDiff) % 360
        }));
        requestRedraw();
      } else {
        // 视图平移
        setPanOffset(prev => ({
          x: prev.x + deltaX,
          y: prev.y + deltaY
        }));
      }

      // 只更新ref，不触发重新渲染
      dragStartRef.current = { x, y };
    }
  };

  const handleMouseUp = () => {
    // 完成蒙版绘制
    if (isDrawingMask && currentMaskShape) {
      finishMaskDrawing();
    }

    if (textureMode !== 'none') {
      console.log('贴图变换完成:', textureTransform);
    }
    setIsDragging(false);
    setDragStart(null);
    dragStartRef.current = null;
    setTextureMode('none');
  };

  // 完成蒙版绘制
  const finishMaskDrawing = () => {
    if (!currentMaskShape) return;

    // 转换为UV蒙版路径格式
    let finalPathUV: {u: number, v: number}[] = [];

    if (currentMaskShape.type === 'freehand') {
      finalPathUV = currentMaskShape.points;
    } else if (currentMaskShape.type === 'rectangle' && currentMaskShape.startPoint && currentMaskShape.endPoint) {
      // 生成矩形UV路径
      const { startPoint, endPoint } = currentMaskShape;
      finalPathUV = [
        { u: startPoint.u, v: startPoint.v },
        { u: endPoint.u, v: startPoint.v },
        { u: endPoint.u, v: endPoint.v },
        { u: startPoint.u, v: endPoint.v },
        { u: startPoint.u, v: startPoint.v } // 闭合
      ];
    } else if (currentMaskShape.type === 'circle' && currentMaskShape.startPoint && currentMaskShape.endPoint) {
      // 生成圆形UV路径
      const { startPoint, endPoint } = currentMaskShape;
      const centerU = startPoint.u;
      const centerV = startPoint.v;
      const radiusU = Math.abs(endPoint.u - startPoint.u);
      const radiusV = Math.abs(endPoint.v - startPoint.v);
      const radius = Math.sqrt(radiusU * radiusU + radiusV * radiusV);

      // 生成圆形点
      finalPathUV = [];
      const segments = 32; // 圆形分段数
      for (let i = 0; i <= segments; i++) {
        const angle = (i / segments) * 2 * Math.PI;
        finalPathUV.push({
          u: centerU + Math.cos(angle) * radius,
          v: centerV + Math.sin(angle) * radius
        });
      }
    }

    if (finalPathUV.length > 2) {
      // 计算UV边界框
      let uvMapping = { u1: 0, v1: 0, u2: 1, v2: 1 };

      if (currentMaskShape.type === 'freehand') {
        // 自由绘制的边界框
        const minU = Math.min(...finalPathUV.map(p => p.u));
        const maxU = Math.max(...finalPathUV.map(p => p.u));
        const minV = Math.min(...finalPathUV.map(p => p.v));
        const maxV = Math.max(...finalPathUV.map(p => p.v));
        uvMapping = { u1: minU, v1: minV, u2: maxU, v2: maxV };
      } else if (currentMaskShape.type === 'rectangle' && currentMaskShape.startPoint && currentMaskShape.endPoint) {
        // 矩形边界
        const { startPoint, endPoint } = currentMaskShape;
        uvMapping = {
          u1: Math.min(startPoint.u, endPoint.u),
          v1: Math.min(startPoint.v, endPoint.v),
          u2: Math.max(startPoint.u, endPoint.u),
          v2: Math.max(startPoint.v, endPoint.v)
        };
      } else if (currentMaskShape.type === 'circle' && currentMaskShape.startPoint && currentMaskShape.endPoint) {
        // 圆形边界
        const { startPoint, endPoint } = currentMaskShape;
        const centerU = startPoint.u;
        const centerV = startPoint.v;
        const radiusU = Math.abs(endPoint.u - startPoint.u);
        const radiusV = Math.abs(endPoint.v - startPoint.v);
        const radius = Math.sqrt(radiusU * radiusU + radiusV * radiusV);
        uvMapping = {
          u1: centerU - radius,
          v1: centerV - radius,
          u2: centerU + radius,
          v2: centerV + radius
        };
      }

      // 调用Redux完成蒙版创建
      dispatch(finishCreatingMask({
        uvMapping: uvMapping
      }));

      // 保持本地状态（用于兼容性）
      setMaskPathUV(finalPathUV);
      const screenPath = finalPathUV.map(uvPoint => uvToScreenCoordinates(uvPoint.u, uvPoint.v));
      setMaskPath(screenPath);

      message.success(`🎭 蒙版创建完成！使用${currentMaskShape.type === 'rectangle' ? '矩形' : currentMaskShape.type === 'circle' ? '圆形' : '画笔'}工具`);
      console.log('✅ 蒙版已添加到Redux状态，现在可以上传贴图了！', { uvMapping, regions: regions.length + 1 });
    }

    // 重置绘制状态
    setIsDrawingMask(false);
    setCurrentMaskShape(null);
    setMaskStartPoint(null);
  };


  // 应用贴图
  const applyTexture = () => {
    if (!activeTexture || !selectedNode) {
      message.error('请先选择贴图和节点');
      return;
    }

    // 如果没有蒙版区域，使用整个UV空间
    let maskRegion;
    if (regions.length > 0) {
      // 使用第一个蒙版区域
      maskRegion = regions[0];
    } else if (maskPath.length >= 3) {
      // 使用临时绘制的蒙版
      const centerX = maskPath.reduce((sum, p) => sum + p.x, 0) / maskPath.length;
      const centerY = maskPath.reduce((sum, p) => sum + p.y, 0) / maskPath.length;

      // 转换为UV坐标
      const centerUV = screenToUVCoordinates(centerX, centerY);
      maskRegion = {
        id: `temp_${Date.now()}`,
        uvMapping: {
          u1: centerUV.u - 0.1,
          v1: centerUV.v - 0.1,
          u2: centerUV.u + 0.1,
          v2: centerUV.v + 0.1
        }
      };
    } else {
      message.error('请先绘制蒙版区域或创建蒙版');
      return;
    }

    dispatch(applyTextureToMask({
      textureId: activeTexture.id,
      maskId: maskRegion.id,
      nodeId: selectedNode.id,
      meshId: selectedMesh?.id,
      primitiveIndex: selectedPrimitive,
      // 传递贴图变换参数（使用新的相对坐标系统）
      transform: {
        position: {
          maskRelativeX: textureTransform.maskRelativeX,
          maskRelativeY: textureTransform.maskRelativeY,
          // 保留旧的x,y以兼容没有蒙版的情况
          x: textureTransform.x,
          y: textureTransform.y
        },
        scale: textureTransform.scale,
        rotation: textureTransform.rotation
      },
      // 传递蒙版UV映射信息
      uvMapping: maskRegion.uvMapping
    }));

    console.log('🎨 应用贴图参数:', {
      textureId: activeTexture.id,
      transform: textureTransform,
      uvMapping: maskRegion.uvMapping,
      nodeId: selectedNode.id
    });

    message.success('贴图已应用到3D模型！');
    setMaskPath([]);
  };

  // 重置视图
  const resetView = () => {
    setZoom(100);
    setPanOffset({ x: 0, y: 0 });
    message.info('视图已重置');
  };

  // 自动定位贴图到蒙版中心并缩放适配（使用相对坐标系统）
  const autoPositionTextureToMask = (textureFile: any) => {
    if (regions.length === 0) {
      console.warn('没有蒙版区域，无法自动定位贴图');
      return;
    }

    // 获取第一个蒙版作为参考（支持单蒙版模式）
    const maskRegion = regions[0];

    if (!maskRegion.uvMapping) {
      console.warn('蒙版区域没有UV映射信息');
      return;
    }

    // 获取蒙版UV边界
    const maskUV = maskRegion.uvMapping;
    const maskWidthU = Math.abs(maskUV.u2 - maskUV.u1);
    const maskHeightV = Math.abs(maskUV.v2 - maskUV.v1);

    // 计算贴图应该的缩放比例，确保贴图稍微小于蒙版区域
    const targetScale = 0.8; // 直接设置为80%的蒙版大小

    // 在新的相对坐标系统中：
    // - 中心位置是 (0, 0)
    // - 所以直接设置为中心即可
    setTextureTransform({
      maskRelativeX: 0,  // 蒙版中心
      maskRelativeY: 0,  // 蒙版中心
      scale: targetScale,
      rotation: 0
    });

    console.log('自动定位贴图（相对坐标系统）:', {
      maskCenter: {
        u: (maskUV.u1 + maskUV.u2) / 2,
        v: (maskUV.v1 + maskUV.v2) / 2
      },
      maskSize: { width: maskWidthU, height: maskHeightV },
      targetScale,
      relativePosition: { x: 0, y: 0 }
    });

    message.success(`艹！贴图已自动定位到蒙版中心，缩放比例: ${(targetScale * 100).toFixed(0)}%`);
  };

  // 初始化高DPI画布
  useEffect(() => {
    setupHighDPICanvas();
  }, [setupHighDPICanvas]);

  // 监听窗口大小变化，重新设置画布
  useEffect(() => {
    const handleResize = () => {
      setupHighDPICanvas();
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [setupHighDPICanvas]);

  // 实时预览：当贴图变换时更新3D模型
  useEffect(() => {
    if (realtimePreview && activeTexture && regions.length > 0) {
      // 获取第一个应用的贴图或创建一个新的
      const appliedTexture = appliedTextures.find(at => 
        at.textureId === activeTexture.id && at.maskId === regions[0].id
      );
      
      if (appliedTexture) {
        // 更新现有的应用贴图
        dispatch(updateAppliedTexture({
          id: appliedTexture.id,
          updates: {
            position: {
              x: textureTransform.x,
              y: textureTransform.y,
              maskRelativeX: textureTransform.maskRelativeX,
              maskRelativeY: textureTransform.maskRelativeY
            },
            scale: textureTransform.scale,
            rotation: textureTransform.rotation
          }
        }));
      } else if (regions.length > 0) {
        // 如果没有应用过，创建一个临时的应用贴图用于预览
        dispatch(applyTextureToMask({
          textureId: activeTexture.id,
          maskId: regions[0].id,
          nodeId: selectedNode?.id,
          meshId: selectedMesh?.id,
          primitiveIndex: selectedPrimitive,
          transform: {
            position: {
              maskRelativeX: textureTransform.maskRelativeX,
              maskRelativeY: textureTransform.maskRelativeY,
              x: textureTransform.x,
              y: textureTransform.y
            },
            scale: textureTransform.scale,
            rotation: textureTransform.rotation
          },
          uvMapping: regions[0].uvMapping
        }));
      }
    }
  }, [textureTransform, realtimePreview, activeTexture, regions]);

  // 重新绘制 - 直接触发drawUVEditor，避免循环依赖
  useEffect(() => {
    drawUVEditor();
  }, [selectedMesh, currentPrimitive, zoom, panOffset, activeTexture, maskPath, maskPathUV, showWireframe, currentMaskShape, textureTransform, selectedNode, nodes, meshes, selectedNodeId, selectedPrimitive]);

  // 清理RAF
  useEffect(() => {
    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, []);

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
      styles={{
        header: { color: '#ffffff', borderBottom: '1px solid #555555' },
        body: { padding: '12px' }
      }}
    >
      {/* 编辑模式切换 */}
      <div style={{ marginBottom: '16px' }}>
        <Text style={{ color: '#cccccc', fontSize: '14px', fontWeight: 'bold', marginBottom: '8px', display: 'block' }}>
          编辑模式:
        </Text>
        <Space direction="vertical" style={{ width: '100%' }}>
          <Segmented
            size="small"
            value={editMode}
            onChange={(value) => handleModeChange(value as 'texture' | 'mask')}
            options={[
              { label: '🎭 蒙版编辑', value: 'mask' },
              { label: '🖼️ 贴图编辑', value: 'texture' }
            ]}
            style={{ background: '#3c3c3c' }}
          />

          {/* 预览模式开关 */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: '#3c3c3c', borderRadius: '6px' }}>
            <Space>
              <SearchOutlined style={{ color: '#1890ff' }} />
              <Text style={{ color: '#cccccc', fontSize: '13px' }}>
                预览模式
              </Text>
            </Space>
            <Switch
              size="small"
              checked={isPreviewMode}
              onChange={(checked) => {
                setIsPreviewMode(checked);
                if (checked) {
                  message.info('预览模式：可拖拽查看，使用进度条缩放');
                }
              }}
            />
          </div>

          {isPreviewMode && (
            <div style={{ fontSize: '11px', color: '#888888', padding: '4px 8px', background: '#2a2a2a', borderRadius: '4px' }}>
              💡 预览模式下：鼠标拖拽移动，使用下方进度条缩放
            </div>
          )}
          
          {/* 实时预览开关 */}
          {editMode === 'texture' && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', background: '#3c3c3c', borderRadius: '6px', marginTop: '8px' }}>
              <Space>
                <EyeOutlined style={{ color: '#52c41a' }} />
                <Text style={{ color: '#cccccc', fontSize: '13px' }}>
                  实时预览
                </Text>
              </Space>
              <Switch
                size="small"
                checked={realtimePreview}
                onChange={(checked) => {
                  setRealtimePreview(checked);
                  if (checked) {
                    message.info('实时预览已开启：拖拽贴图时3D模型会同步更新');
                  } else {
                    message.info('实时预览已关闭：需要点击"应用贴图"按钮才能更新3D模型');
                  }
                }}
              />
            </div>
          )}
        </Space>
      </div>

      {/* 控制面板 */}
      <div style={{ marginBottom: '12px' }}>
        {/* 根据编辑模式显示不同的控制按钮 */}
        {editMode === 'texture' ? (
          // 贴图编辑模式按钮
          <Space split={<Divider type="vertical" />} wrap style={{ marginBottom: '8px', width: '100%' }}>
            <Upload {...uploadProps} disabled={regions.length === 0}>
              <Button
                type="primary"
                size="small"
                icon={<CloudUploadOutlined />}
                disabled={regions.length === 0}
                title={regions.length === 0 ? "请先创建蒙版区域才能上传贴图" : "上传贴图文件"}
              >
                上传贴图
                {regions.length === 0 && <span style={{ marginLeft: '4px', color: '#ff4d4f' }}>(需要蒙版)</span>}
              </Button>
            </Upload>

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
              disabled={!activeTexture || !selectedMesh}
              title={`${realtimePreview ? '确认' : '应用'}贴图到3D模型
缩放: ${(textureTransform.scale * 100).toFixed(0)}%
旋转: ${textureTransform.rotation.toFixed(0)}°
${regions.length > 0 ? `相对位置: (${textureTransform.maskRelativeX.toFixed(2)}, ${textureTransform.maskRelativeY.toFixed(2)})` : `位置: (${textureTransform.x.toFixed(0)}, ${textureTransform.y.toFixed(0)})`}`}
            >
              {realtimePreview ? '确认应用' : '应用贴图'}
              {regions.length > 0 || maskPath.length >= 3 ? ' 到蒙版区域' : ''}
            </Button>
          </Space>
        ) : (
          // 蒙版编辑模式按钮
          <Space split={<Divider type="vertical" />} wrap style={{ marginBottom: '8px', width: '100%' }}>
            {/* 蒙版工具选择 */}
            <Text style={{ color: '#cccccc', fontSize: '12px' }}>绘制工具:</Text>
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
              danger
              size="small"
              icon={<ClearOutlined />}
              disabled={regions.length === 0 || isEditing}
              onClick={() => dispatch(clearAllMasks())}
              title="清除蒙版重新开始"
            >
              清除蒙版
            </Button>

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
                setTextureTransform(prev => ({
                  ...prev,
                  scale: 1,
                  maskRelativeX: 0,
                  maskRelativeY: 0,
                  x: 0,
                  y: 0,
                  rotation: 0
                }));
                message.info('贴图已重置到蒙版中心');
              }}
              title="重置贴图变换"
            >
              重置贴图
            </Button>
            {/* 自动定位按钮 - 仅在存在蒙版时显示 */}
            {regions.length > 0 && (
              <Button
                size="small"
                icon={<SearchOutlined />}
                onClick={() => activeTexture && autoPositionTextureToMask(activeTexture)}
                title="自动定位到蒙版中心"
              >
                自动定位
              </Button>
            )}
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
          min={25}
          max={500}
          value={zoom}
          onChange={setZoom}
          tooltip={{ formatter: (value) => `${value}%` }}
        />
        <ZoomInOutlined style={{ color: '#888888' }} />
        <span style={{ color: '#cccccc', fontSize: '12px', minWidth: '40px' }}>
          {zoom}%
        </span>
        {/* 快捷缩放按钮 */}
        <Space.Compact size="small">
          <Button
            size="small"
            onClick={() => setZoom(50)}
            type={zoom === 50 ? 'primary' : 'default'}
            title="50%"
          >
            50%
          </Button>
          <Button
            size="small"
            onClick={() => setZoom(100)}
            type={zoom === 100 ? 'primary' : 'default'}
            title="100%"
          >
            100%
          </Button>
          <Button
            size="small"
            onClick={() => setZoom(200)}
            type={zoom === 200 ? 'primary' : 'default'}
            title="200%"
          >
            200%
          </Button>
        </Space.Compact>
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
        style={{
          width: '100%',
          height: '400px',
          border: '2px solid #555555',
          borderRadius: '4px',
          cursor: editMode === 'mask' && currentTool ? 'crosshair' : isDragging ? 'grabbing' : isPreviewMode ? 'grab' : 'grab',
          background: '#1a1a1a',
          display: 'block',
          touchAction: 'none', // 禁用触摸滚动
          overscrollBehavior: 'contain', // 防止滚动链
          userSelect: 'none', // 禁用文本选择
          msUserSelect: 'none',
          WebkitUserSelect: 'none' // 修复大小写
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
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
          • ✋ 移动模式：直接拖拽贴图<br/>
          • 👁️ 开启"实时预览"可即时查看3D效果
        </div>
      </div>
    </Card>
  );
};

export default UVEditorSection;
