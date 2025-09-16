import React, { useRef, useEffect, useState, useCallback, useMemo } from 'react';
import { Card, Button, Divider, Space, Slider, message, Typography, Select, Upload, Segmented, Tag, Switch, Row, Col } from 'antd';
import { ZoomInOutlined, ZoomOutOutlined, ReloadOutlined, EditOutlined, SaveOutlined, EyeOutlined, CloudUploadOutlined, DragOutlined, RotateLeftOutlined, FullscreenOutlined, BorderOutlined, RadiusSettingOutlined, PlusOutlined, DeleteOutlined, ClearOutlined, CameraOutlined, ThunderboltOutlined } from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { applyTextureToMask, addUploadedTexture, selectTexture, setUploading, setUploadError, updateAppliedTexture } from '@store/slices/textureSlice';
import { setCurrentTool, selectMask, deleteMask, clearAllMasks, startCreatingMask, finishCreatingMask, updateCreatingMask, cancelCreatingMask } from '@store/slices/maskSlice';
import { setSixViewCaptures, setSelectedView, updateViewMask, updateViewTexture, clearAllViewMasks } from '@store/slices/sixViewSlice';
import { SixViewRenderer, ViewCapture } from '@utils/sixViewRenderer';
import { TextureBlender } from '@utils/textureBlender';
import modelManager from '@utils/modelManager';
import * as THREE from 'three';

const { Text } = Typography;

interface ViewEditorProps {
  view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom';
  capture: ViewCapture | null;
  isSelected: boolean;
  onSelect: () => void;
  selectedTextureId: string | null;
  onTextureSelect: (textureId: string | null) => void;
}

const ViewEditor: React.FC<ViewEditorProps> = ({ view, capture, isSelected, onSelect, selectedTextureId, onTextureSelect }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageDataRef = useRef<ImageData | null>(null); // 缓存图像数据用于像素检测
  const dispatch = useDispatch();
  const [editMode, setEditMode] = useState<'texture' | 'mask'>('mask'); // 默认蒙版模式
  const [isDrawingMask, setIsDrawingMask] = useState(false);
  const [maskStartPoint, setMaskStartPoint] = useState<{x: number, y: number} | null>(null);
  const [currentMaskRect, setCurrentMaskRect] = useState<{x: number, y: number, width: number, height: number} | null>(null);
  const [selectedMaskId, setSelectedMaskId] = useState<string | null>(null);
  const [isDraggingTexture, setIsDraggingTexture] = useState(false);
  const [dragStartPos, setDragStartPos] = useState<{x: number, y: number} | null>(null);
  const [isCreatingMask, setIsCreatingMask] = useState(false);  // 防止重复创建蒙版
  const [isCtrlPressed, setIsCtrlPressed] = useState(false); // 检测Ctrl键状态
  const [currentMousePos, setCurrentMousePos] = useState<{x: number, y: number} | null>(null); // 当前鼠标位置
  const [showGrid, setShowGrid] = useState(true); // 是否显示网格线
  const [textureMode, setTextureMode] = useState<'none' | 'move' | 'resize' | 'rotate'>('none'); // 贴图交互模式
  const [textureHovered, setTextureHovered] = useState(false); // 贴图悬停状态
  const dragStartRef = useRef<{x: number, y: number} | null>(null); // 拖拽起始点

  const viewMasks = useSelector((state: RootState) => state.sixView.viewMasks[view] || []);
  const currentViewTextures = useSelector((state: RootState) => state.sixView.viewTextures[view] || []);
  const currentTool = useSelector((state: RootState) => state.mask.currentTool);

  // 绘制贴图控制点
  const drawTextureControls = (
    context: CanvasRenderingContext2D,
    texture: any,
    mask: any,
    canvas: HTMLCanvasElement
  ) => {
    context.save();

    // 计算贴图位置
    const maskX = mask.bounds.minX * canvas.width;
    const maskY = mask.bounds.minY * canvas.height;
    const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
    const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

    const textureX = maskX + texture.x * maskWidth;
    const textureY = maskY + texture.y * maskHeight;
    const textureSize = Math.min(maskWidth, maskHeight) * texture.scale;

    // 绘制贴图边框
    context.strokeStyle = textureHovered || textureMode !== 'none' ? '#ff4d4f' : '#52c41a';
    context.lineWidth = 2;
    context.setLineDash([3, 3]);
    context.strokeRect(
      textureX - textureSize/2,
      textureY - textureSize/2,
      textureSize,
      textureSize
    );
    context.setLineDash([]);

    // 绘制控制点
    const handleSize = 8;
    const handles = [
      { x: textureX - textureSize/2, y: textureY - textureSize/2, type: 'resize', color: '#1890ff' }, // 左上角 - 缩放
      { x: textureX + textureSize/2, y: textureY - textureSize/2, type: 'rotate', color: '#f759ab' }, // 右上角 - 旋转
      { x: textureX - textureSize/2, y: textureY + textureSize/2, type: 'resize', color: '#1890ff' }, // 左下角 - 缩放
      { x: textureX + textureSize/2, y: textureY + textureSize/2, type: 'resize', color: '#1890ff' }, // 右下角 - 缩放
    ];

    handles.forEach((handle, index) => {
      context.fillStyle = handle.color;
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1;

      if (handle.type === 'rotate' && index === 1) {
        // 旋转控制点 - 绘制为圆形
        context.beginPath();
        context.arc(handle.x, handle.y, handleSize/2, 0, 2 * Math.PI);
        context.fill();
        context.stroke();

        // 添加旋转箭头图标
        context.save();
        context.translate(handle.x, handle.y);
        context.strokeStyle = '#ffffff';
        context.lineWidth = 1;
        context.beginPath();
        context.arc(0, 0, 3, 0, Math.PI * 1.5);
        context.stroke();
        // 箭头
        context.beginPath();
        context.moveTo(2, -2);
        context.lineTo(0, -4);
        context.lineTo(-1, -2);
        context.stroke();
        context.restore();
      } else {
        // 缩放控制点 - 绘制为正方形
        context.fillRect(
          handle.x - handleSize/2,
          handle.y - handleSize/2,
          handleSize,
          handleSize
        );
        context.strokeRect(
          handle.x - handleSize/2,
          handle.y - handleSize/2,
          handleSize,
          handleSize
        );
      }
    });

    // 绘制中心移动控制点
    context.fillStyle = '#52c41a';
    context.strokeStyle = '#ffffff';
    context.lineWidth = 1;
    context.beginPath();
    context.arc(textureX, textureY, 4, 0, 2 * Math.PI);
    context.fill();
    context.stroke();

    context.restore();
  };

  // 添加ViewEditor内部的状态监听
  useEffect(() => {
    console.log(`ViewEditor [${view}] - currentViewTextures状态变化:`, currentViewTextures);
  }, [currentViewTextures, view]);

  // 检测鼠标是否在贴图区域内
  const isMouseInTextureArea = (mouseX: number, mouseY: number): boolean => {
    if (!selectedTextureId || currentViewTextures.length === 0) return false;

    const texture = currentViewTextures.find(t => t.id === selectedTextureId);
    if (!texture || !texture.maskId) return false;

    const mask = viewMasks.find(m => m.id === texture.maskId);
    if (!mask || !mask.bounds) return false;

    const canvas = canvasRef.current;
    if (!canvas) return false;

    // 计算贴图在画布上的实际位置
    const maskX = mask.bounds.minX * canvas.width;
    const maskY = mask.bounds.minY * canvas.height;
    const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
    const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

    const textureX = maskX + texture.x * maskWidth;
    const textureY = maskY + texture.y * maskHeight;
    const textureSize = Math.min(maskWidth, maskHeight) * texture.scale;

    // 检查鼠标是否在贴图范围内
    return mouseX >= textureX - textureSize/2 &&
           mouseX <= textureX + textureSize/2 &&
           mouseY >= textureY - textureSize/2 &&
           mouseY <= textureY + textureSize/2;
  };

  // 获取贴图控制点
  const getTextureControlPoint = (mouseX: number, mouseY: number): string | null => {
    if (!selectedTextureId || currentViewTextures.length === 0) return null;

    const texture = currentViewTextures.find(t => t.id === selectedTextureId);
    if (!texture || !texture.maskId) return null;

    const mask = viewMasks.find(m => m.id === texture.maskId);
    if (!mask || !mask.bounds) return null;

    const canvas = canvasRef.current;
    if (!canvas) return null;

    const maskX = mask.bounds.minX * canvas.width;
    const maskY = mask.bounds.minY * canvas.height;
    const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
    const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

    const textureX = maskX + texture.x * maskWidth;
    const textureY = maskY + texture.y * maskHeight;
    const textureSize = Math.min(maskWidth, maskHeight) * texture.scale;

    const handleSize = 12;
    const handles = [
      { x: textureX - textureSize/2, y: textureY - textureSize/2, type: 'resize' },
      { x: textureX + textureSize/2, y: textureY - textureSize/2, type: 'rotate' },
      { x: textureX - textureSize/2, y: textureY + textureSize/2, type: 'resize' },
      { x: textureX + textureSize/2, y: textureY + textureSize/2, type: 'resize' },
    ];

    for (const handle of handles) {
      if (Math.abs(mouseX - handle.x) < handleSize && Math.abs(mouseY - handle.y) < handleSize) {
        return handle.type;
      }
    }

    return null;
  };

  // 添加键盘事件监听
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Control') setIsCtrlPressed(true);

      // 键盘快捷键操作
      if (isSelected && selectedTextureId) {
        const texture = currentViewTextures.find(t => t.id === selectedTextureId);
        if (!texture) return;

        let updateData = {};

        switch (e.key) {
          case 'Delete':
          case 'Backspace':
            // 删除选中的贴图
            const updatedTextures = currentViewTextures.filter(t => t.id !== selectedTextureId);
            dispatch(updateViewTexture({ view, texture: null })); // 触发删除
            onTextureSelect(null);
            e.preventDefault();
            break;
          case 'r':
          case 'R':
            if (isCtrlPressed) {
              // Ctrl+R: 重置贴图
              updateData = { scale: 1, rotation: 0 };
              e.preventDefault();
            }
            break;
          case 'c':
          case 'C':
            if (isCtrlPressed) {
              // Ctrl+C: 居中贴图
              updateData = { x: 0.5, y: 0.5 };
              e.preventDefault();
            }
            break;
        }

        if (Object.keys(updateData).length > 0) {
          dispatch(updateViewTexture({
            view,
            texture: { ...texture, ...updateData }
          }));
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Control') setIsCtrlPressed(false);
    };

    if (isSelected) {
      window.addEventListener('keydown', handleKeyDown);
      window.addEventListener('keyup', handleKeyUp);
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [isSelected, selectedTextureId, currentViewTextures, isCtrlPressed, view, dispatch]);

  // 检测指定像素是否在物体区域内（非透明/非白色背景）
  const isPixelOnObject = (x: number, y: number): boolean => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || !imageDataRef.current) return false;

    const pixelX = Math.floor(x * canvas.width);
    const pixelY = Math.floor(y * canvas.height);

    if (pixelX < 0 || pixelX >= canvas.width || pixelY < 0 || pixelY >= canvas.height) {
      return false;
    }

    const imageData = imageDataRef.current;
    const index = (pixelY * canvas.width + pixelX) * 4;

    const r = imageData.data[index];
    const g = imageData.data[index + 1];
    const b = imageData.data[index + 2];
    const a = imageData.data[index + 3];

    // 检测是否为透明或接近白色的背景
    const isTransparent = a < 100; // 透明度阈值
    const isWhiteBackground = r > 240 && g > 240 && b > 240; // 接近白色

    return !isTransparent && !isWhiteBackground;
  };

  // 检查矩形区域是否有足够的物体像素
  const isRectangleOnObject = (x: number, y: number, width: number, height: number): boolean => {
    const samplePoints = 20; // 采样点数量
    let objectPixels = 0;

    for (let i = 0; i < samplePoints; i++) {
      for (let j = 0; j < samplePoints; j++) {
        const sampleX = x + (i / (samplePoints - 1)) * width;
        const sampleY = y + (j / (samplePoints - 1)) * height;

        if (isPixelOnObject(sampleX, sampleY)) {
          objectPixels++;
        }
      }
    }

    // 要求至少30%的采样点在物体上
    const threshold = samplePoints * samplePoints * 0.3;
    return objectPixels >= threshold;
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !capture) return;

    canvas.width = 256;
    canvas.height = 256;

    // 优化Canvas性能
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return;

    const img = new Image();
    img.onload = () => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);

      // 缓存图像数据用于像素检测
      imageDataRef.current = context.getImageData(0, 0, canvas.width, canvas.height);

      // 绘制已完成的蒙版
      if (viewMasks.length > 0) {
        context.save();
        viewMasks.forEach(mask => {
          context.globalAlpha = 0.3;
          context.fillStyle = '#1890ff';
          context.strokeStyle = '#1890ff';
          context.lineWidth = 2;

          if (mask.type === 'rectangle' && mask.bounds) {
            // 矩形蒙版
            const x = mask.bounds.minX * canvas.width;
            const y = mask.bounds.minY * canvas.height;
            const width = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
            const height = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

            context.fillRect(x, y, width, height);
            context.strokeRect(x, y, width, height);
          } else {
            // 自由绘制蒙版
            context.beginPath();
            mask.points.forEach((point, index) => {
              if (index === 0) {
                context.moveTo(point.x * canvas.width, point.y * canvas.height);
              } else {
                context.lineTo(point.x * canvas.width, point.y * canvas.height);
              }
            });
            context.closePath();
            context.fill();
            context.stroke();
          }
        });
        context.restore();
      }

      // 绘制当前正在绘制的矩形蒙版
      if (isDrawingMask && currentMaskRect && currentTool === 'rectangle') {
        context.save();
        context.globalAlpha = 0.3;
        context.fillStyle = '#52c41a';
        context.strokeStyle = '#52c41a';
        context.lineWidth = 2;
        context.setLineDash([5, 5]);

        context.fillRect(currentMaskRect.x, currentMaskRect.y, currentMaskRect.width, currentMaskRect.height);
        context.strokeRect(currentMaskRect.x, currentMaskRect.y, currentMaskRect.width, currentMaskRect.height);
        context.restore();
      }

      // 绘制贴图 - 使用Promise确保所有贴图都加载完成后再绘制
      if (currentViewTextures.length > 0) {
        console.log('开始绘制贴图:', currentViewTextures);

        const texturePromises = currentViewTextures.map(texture => {
          return new Promise<void>((resolve) => {
            if (!texture.imageUrl) {
              resolve();
              return;
            }

            const textureImg = new Image();
            textureImg.onload = () => {
              console.log('贴图加载成功:', texture.imageUrl);

              // 找到对应的蒙版
              const mask = viewMasks.find(m => m.id === texture.maskId);
              if (!mask || !mask.bounds) {
                console.log('未找到对应蒙版:', texture.maskId);
                resolve();
                return;
              }

              console.log('开始绘制贴图到蒙版:', mask.bounds);

              context.save();

              // 计算蒙版区域的实际像素坐标
              const maskX = mask.bounds.minX * canvas.width;
              const maskY = mask.bounds.minY * canvas.height;
              const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
              const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

              // 计算贴图在蒙版内的位置
              const textureX = maskX + texture.x * maskWidth;
              const textureY = maskY + texture.y * maskHeight;

              // 计算贴图尺寸
              const textureSize = Math.min(maskWidth, maskHeight) * texture.scale;

              console.log('贴图绘制参数:', {
                maskX, maskY, maskWidth, maskHeight,
                textureX, textureY, textureSize,
                texture: { x: texture.x, y: texture.y, scale: texture.scale }
              });

              // 设置裁剪区域为蒙版
              context.beginPath();
              context.rect(maskX, maskY, maskWidth, maskHeight);
              context.clip();

              // 变换到贴图中心
              context.translate(textureX, textureY);
              context.rotate(texture.rotation * Math.PI / 180);

              // 绘制贴图
              context.drawImage(
                textureImg,
                -textureSize/2,
                -textureSize/2,
                textureSize,
                textureSize
              );

              context.restore();
              console.log('贴图绘制完成');
              resolve();
            };

            textureImg.onerror = (error) => {
              console.error('贴图加载失败:', texture.imageUrl, error);
              resolve();
            };

            textureImg.crossOrigin = 'anonymous';
            textureImg.src = texture.imageUrl;
          });
        });

        // 等待所有贴图加载完成
        Promise.all(texturePromises).then(() => {
          console.log('所有贴图绘制完成');

          // 绘制贴图控制点
          if (editMode === 'texture' && selectedTextureId) {
            const selectedTexture = currentViewTextures.find(t => t.id === selectedTextureId);
            if (selectedTexture) {
              const mask = viewMasks.find(m => m.id === selectedTexture.maskId);
              if (mask && mask.bounds) {
                drawTextureControls(context, selectedTexture, mask, canvas);
              }
            }
          }
        });
      }
    };
    img.src = capture.imageData;

  }, [capture, viewMasks, currentViewTextures, isDrawingMask, currentMaskRect, currentTool]);

  // 防抖的贴图重绘effect - 避免频繁重绘
  const redrawTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastRenderStateRef = useRef<string>('');

  useEffect(() => {
    const currentState = JSON.stringify({
      textureCount: currentViewTextures.length,
      maskCount: viewMasks.length,
      captureId: capture?.imageData.slice(0, 50), // 只取一小部分作为ID
      textures: currentViewTextures.map(t => ({ // 包含贴图的详细状态
        id: t.id,
        x: t.x,
        y: t.y,
        scale: t.scale,
        rotation: t.rotation,
        imageUrl: t.imageUrl
      })),
      selectedTextureId,
      editMode
    });

    // 如果状态没有实际变化，跳过重绘
    if (currentState === lastRenderStateRef.current) {
      return;
    }

    lastRenderStateRef.current = currentState;

    // 清除之前的定时器
    if (redrawTimeoutRef.current) {
      clearTimeout(redrawTimeoutRef.current);
    }

    // 防抖重绘：只有在状态稳定100ms后才执行重绘
    redrawTimeoutRef.current = setTimeout(() => {
      const canvas = canvasRef.current;
      const reDrawCtx = canvas?.getContext('2d');
      if (!canvas || !reDrawCtx || !capture) return;

      console.log('执行防抖重绘，贴图数量:', currentViewTextures.length, '贴图详情:', currentViewTextures);

      const img = new Image();
      img.onload = () => {
        reDrawCtx.clearRect(0, 0, canvas.width, canvas.height);
        reDrawCtx.drawImage(img, 0, 0, canvas.width, canvas.height);

        // 重新缓存图像数据
        imageDataRef.current = reDrawCtx.getImageData(0, 0, canvas.width, canvas.height);

        // 绘制辅助网格线和坐标标尺（仅在选中且启用时显示）
        if (isSelected && showGrid) {
          reDrawCtx.save();

          // 绘制网格线
          reDrawCtx.strokeStyle = 'rgba(200, 200, 200, 0.3)';
          reDrawCtx.lineWidth = 1;
          reDrawCtx.setLineDash([2, 2]);

          // 绘制垂直网格线
          for (let i = 1; i < 10; i++) {
            const x = (canvas.width / 10) * i;
            reDrawCtx.beginPath();
            reDrawCtx.moveTo(x, 0);
            reDrawCtx.lineTo(x, canvas.height);
            reDrawCtx.stroke();
          }

          // 绘制水平网格线
          for (let i = 1; i < 10; i++) {
            const y = (canvas.height / 10) * i;
            reDrawCtx.beginPath();
            reDrawCtx.moveTo(0, y);
            reDrawCtx.lineTo(canvas.width, y);
            reDrawCtx.stroke();
          }

          reDrawCtx.setLineDash([]);

          // 绘制坐标标尺
          reDrawCtx.fillStyle = 'rgba(0, 0, 0, 0.6)';
          reDrawCtx.font = '9px Arial';
          reDrawCtx.textAlign = 'center';
          reDrawCtx.textBaseline = 'top';

          // X轴坐标标记（顶部）
          for (let i = 0; i <= 10; i++) {
            const x = (canvas.width / 10) * i;
            const percentage = i * 10;
            reDrawCtx.fillText(`${percentage}%`, x, 2);
          }

          // Y轴坐标标记（左侧）
          reDrawCtx.textAlign = 'left';
          reDrawCtx.textBaseline = 'middle';
          for (let i = 0; i <= 10; i++) {
            const y = (canvas.height / 10) * i;
            const percentage = i * 10;
            reDrawCtx.fillText(`${percentage}%`, 2, y);
          }

          // 绘制鼠标位置十字线
          if (currentMousePos) {
            const mouseX = currentMousePos.x * canvas.width;
            const mouseY = currentMousePos.y * canvas.height;

            reDrawCtx.strokeStyle = 'rgba(255, 0, 0, 0.5)';
            reDrawCtx.lineWidth = 1;
            reDrawCtx.setLineDash([3, 3]);

            // 垂直线
            reDrawCtx.beginPath();
            reDrawCtx.moveTo(mouseX, 0);
            reDrawCtx.lineTo(mouseX, canvas.height);
            reDrawCtx.stroke();

            // 水平线
            reDrawCtx.beginPath();
            reDrawCtx.moveTo(0, mouseY);
            reDrawCtx.lineTo(canvas.width, mouseY);
            reDrawCtx.stroke();

            reDrawCtx.setLineDash([]);
          }

          reDrawCtx.restore();
        }

        // 重绘蒙版
        if (viewMasks.length > 0) {
          reDrawCtx.save();
          viewMasks.forEach(mask => {
            reDrawCtx.globalAlpha = 0.3;
            reDrawCtx.fillStyle = '#1890ff';
            reDrawCtx.strokeStyle = '#1890ff';
            reDrawCtx.lineWidth = 2;

            if (mask.type === 'rectangle' && mask.bounds) {
              const x = mask.bounds.minX * canvas.width;
              const y = mask.bounds.minY * canvas.height;
              const width = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
              const height = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;
              reDrawCtx.fillRect(x, y, width, height);
              reDrawCtx.strokeRect(x, y, width, height);
            }
          });
          reDrawCtx.restore();
        }

        // 重绘贴图
        if (currentViewTextures.length > 0) {
          const promises = currentViewTextures.map(texture => {
            return new Promise<void>((resolve) => {
              if (!texture.imageUrl) {
                resolve();
                return;
              }

              const textureImg = new Image();
              textureImg.onload = () => {
                const mask = viewMasks.find(m => m.id === texture.maskId);
                if (!mask || !mask.bounds) {
                  resolve();
                  return;
                }

                reDrawCtx.save();
                const maskX = mask.bounds.minX * canvas.width;
                const maskY = mask.bounds.minY * canvas.height;
                const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
                const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;
                const textureX = maskX + texture.x * maskWidth;
                const textureY = maskY + texture.y * maskHeight;
                const textureSize = Math.min(maskWidth, maskHeight) * texture.scale;

                reDrawCtx.beginPath();
                reDrawCtx.rect(maskX, maskY, maskWidth, maskHeight);
                reDrawCtx.clip();
                reDrawCtx.translate(textureX, textureY);
                reDrawCtx.rotate(texture.rotation * Math.PI / 180);
                reDrawCtx.drawImage(textureImg, -textureSize/2, -textureSize/2, textureSize, textureSize);

                // 如果是选中的贴图，绘制选择边框
                if (texture.id === selectedTextureId) {
                  reDrawCtx.strokeStyle = '#1890ff';
                  reDrawCtx.lineWidth = 2;
                  reDrawCtx.setLineDash([5, 5]);
                  reDrawCtx.strokeRect(-textureSize/2, -textureSize/2, textureSize, textureSize);
                  reDrawCtx.setLineDash([]);
                }

                reDrawCtx.restore();
                resolve();
              };
              textureImg.onerror = () => resolve();
              textureImg.crossOrigin = 'anonymous';
              textureImg.src = texture.imageUrl;
            });
          });

          Promise.all(promises).then(() => {
            console.log('所有贴图重绘完成');
          });
        }
      };
      img.src = capture.imageData;
    }, 100);

    return () => {
      if (redrawTimeoutRef.current) {
        clearTimeout(redrawTimeoutRef.current);
      }
    };
  }, [currentViewTextures, viewMasks, capture, selectedTextureId, showGrid, isSelected, currentMousePos, editMode]);

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isSelected) {
      onSelect();
      return;
    }

    // 防止重复操作
    if (isCreatingMask || isDrawingMask) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / canvas.width;
    const y = (e.clientY - rect.top) / canvas.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // 贴图编辑模式
    if (editMode === 'texture' && currentViewTextures.length > 0) {
      // 检查是否点击在贴图上
      for (const texture of currentViewTextures) {
        const mask = viewMasks.find(m => m.id === texture.maskId);
        if (!mask || !mask.bounds) continue;

        const maskX = mask.bounds.minX * canvas.width;
        const maskY = mask.bounds.minY * canvas.height;
        const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
        const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

        const textureX = maskX + texture.x * maskWidth;
        const textureY = maskY + texture.y * maskHeight;
        const textureSize = Math.min(maskWidth, maskHeight) * texture.scale;

        // 检查是否点击在贴图上
        if (mouseX >= textureX - textureSize/2 && mouseX <= textureX + textureSize/2 &&
            mouseY >= textureY - textureSize/2 && mouseY <= textureY + textureSize/2) {
          onTextureSelect(texture.id);

          // 检查是否点击在控制点上
          const controlPoint = getTextureControlPoint(mouseX, mouseY);
          if (controlPoint) {
            setTextureMode(controlPoint as 'resize' | 'rotate');
          } else {
            setTextureMode('move');
          }

          setIsDraggingTexture(true);
          setDragStartPos({ x, y });
          dragStartRef.current = { x: mouseX, y: mouseY };
          return;
        }
      }
      // 没有点击在任何贴图上，取消选择
      onTextureSelect(null);
      return;
    }

    if (editMode === 'mask') {
      // 检查点击位置是否在物体上
      if (!isPixelOnObject(x, y)) {
        message.warning('请在3D物体区域内绘制蒙版');
        return;
      }

      // 设置创建状态，防止重复创建
      setIsCreatingMask(true);
      setIsDrawingMask(true);

      console.log(`开始绘制蒙版: 工具=${currentTool}, 位置=(${x.toFixed(3)}, ${y.toFixed(3)}) - 物体区域验证通过`);

      if (currentTool === 'rectangle') {
        // 矩形工具：记录起始点
        setMaskStartPoint({ x, y });
        setCurrentMaskRect({ x: x * canvas.width, y: y * canvas.height, width: 0, height: 0 });
        console.log('矩形绘制开始:', { x, y });
      } else {
        // 其他工具：自由绘制
        setMaskStartPoint({ x, y });
        setCurrentMaskRect(null);
        console.log('自由绘制开始:', { x, y });
      }
    } else if (editMode === 'texture') {
      // 贴图编辑模式 - 检查是否点击在贴图上
      const clickedTexture = currentViewTextures.find(texture => {
        const mask = viewMasks.find(m => m.id === texture.maskId);
        if (!mask || !mask.bounds) return false;

        // 计算贴图在蒙版内的实际位置
        const maskWidth = mask.bounds.maxX - mask.bounds.minX;
        const maskHeight = mask.bounds.maxY - mask.bounds.minY;
        const texX = mask.bounds.minX + texture.x * maskWidth;
        const texY = mask.bounds.minY + texture.y * maskHeight;

        // 贴图尺寸 (相对于蒙版的比例)
        const textureSize = Math.min(maskWidth, maskHeight) * texture.scale * 0.5;

        return x >= texX - textureSize/2 && x <= texX + textureSize/2 &&
               y >= texY - textureSize/2 && y <= texY + textureSize/2;
      });

      if (clickedTexture) {
        onTextureSelect(clickedTexture.id);
        setIsDraggingTexture(true);
        setDragStartPos({ x, y });
      }
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !isSelected) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / canvas.width;
    const y = (e.clientY - rect.top) / canvas.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // 更新当前鼠标位置
    setCurrentMousePos({ x, y });

    // 更新贴图悬停状态
    if (editMode === 'texture' && !isDraggingTexture) {
      setTextureHovered(isMouseInTextureArea(mouseX, mouseY));
    }

    // 处理贴图拖拽
    if (isDraggingTexture && selectedTextureId && dragStartRef.current) {
      const texture = currentViewTextures.find(t => t.id === selectedTextureId);
      if (!texture) return;

      const mask = viewMasks.find(m => m.id === texture.maskId);
      if (!mask || !mask.bounds) return;

      const deltaX = mouseX - dragStartRef.current.x;
      const deltaY = mouseY - dragStartRef.current.y;

      if (textureMode === 'move') {
        // 移动贴图
        const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
        const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

        const newX = texture.x + deltaX / maskWidth;
        const newY = texture.y + deltaY / maskHeight;

        // 限制在蒙版范围内
        const clampedX = Math.max(0, Math.min(1, newX));
        const clampedY = Math.max(0, Math.min(1, newY));

        dispatch(updateViewTexture({
          view,
          texture: { ...texture, x: clampedX, y: clampedY }
        }));
      } else if (textureMode === 'resize') {
        // 缩放贴图
        const maskSize = Math.min(
          (mask.bounds.maxX - mask.bounds.minX) * canvas.width,
          (mask.bounds.maxY - mask.bounds.minY) * canvas.height
        );

        const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
        const scaleChange = distance / maskSize * (deltaX > 0 || deltaY > 0 ? 1 : -1);
        const newScale = Math.max(0.1, Math.min(2, texture.scale + scaleChange));

        dispatch(updateViewTexture({
          view,
          texture: { ...texture, scale: newScale }
        }));
      } else if (textureMode === 'rotate') {
        // 旋转贴图
        const maskX = mask.bounds.minX * canvas.width;
        const maskY = mask.bounds.minY * canvas.height;
        const maskWidth = (mask.bounds.maxX - mask.bounds.minX) * canvas.width;
        const maskHeight = (mask.bounds.maxY - mask.bounds.minY) * canvas.height;

        const textureX = maskX + texture.x * maskWidth;
        const textureY = maskY + texture.y * maskHeight;

        const angle1 = Math.atan2(dragStartRef.current.y - textureY, dragStartRef.current.x - textureX);
        const angle2 = Math.atan2(mouseY - textureY, mouseX - textureX);
        const rotationDiff = (angle2 - angle1) * 180 / Math.PI;

        dispatch(updateViewTexture({
          view,
          texture: { ...texture, rotation: (texture.rotation + rotationDiff) % 360 }
        }));
      }

      dragStartRef.current = { x: mouseX, y: mouseY };
      return;
    }

    if (isDrawingMask && maskStartPoint) {
      if (currentTool === 'rectangle') {
        // 矩形工具：更新当前绘制的矩形
        const startX = Math.min(maskStartPoint.x, x) * canvas.width;
        const startY = Math.min(maskStartPoint.y, y) * canvas.height;
        const width = Math.abs(x - maskStartPoint.x) * canvas.width;
        const height = Math.abs(y - maskStartPoint.y) * canvas.height;

        setCurrentMaskRect({ x: startX, y: startY, width, height });

        // 显示当前绘制蒙版的信息
        console.log(`绘制蒙版: 起点(${(maskStartPoint.x * 100).toFixed(1)}%, ${(maskStartPoint.y * 100).toFixed(1)}%) 当前(${(x * 100).toFixed(1)}%, ${(y * 100).toFixed(1)}%) 尺寸[${(width / canvas.width * 100).toFixed(1)}% × ${(height / canvas.height * 100).toFixed(1)}%]`);
      } else {
        // 其他工具：自由绘制（暂时保留原逻辑）
        // TODO: 实现圆形和自由绘制
      }
    } else if (isDraggingTexture && selectedTextureId && dragStartPos) {
      // 拖动贴图 - 约束在蒙版内
      const texture = currentViewTextures.find(t => t.id === selectedTextureId);
      if (!texture) return;

      const mask = viewMasks.find(m => m.id === texture.maskId);
      if (!mask || !mask.bounds) return;

      // 计算相对于蒙版的新位置
      const maskWidth = mask.bounds.maxX - mask.bounds.minX;
      const maskHeight = mask.bounds.maxY - mask.bounds.minY;

      let newX = (x - mask.bounds.minX) / maskWidth;
      let newY = (y - mask.bounds.minY) / maskHeight;

      // 约束在蒙版范围内 (0-1)
      newX = Math.max(0.1, Math.min(0.9, newX));
      newY = Math.max(0.1, Math.min(0.9, newY));

      dispatch(updateViewTexture({
        view,
        texture: {
          ...texture,
          x: newX,
          y: newY
        }
      }));
    }
  };

  // 处理滚轮事件 - 贴图缩放和旋转
  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    if (!isSelected || editMode !== 'texture' || !selectedTextureId) return;

    e.preventDefault();

    const texture = currentViewTextures.find(t => t.id === selectedTextureId);
    if (!texture) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // 检查鼠标是否在选中的贴图上
    if (!isMouseInTextureArea(mouseX, mouseY)) return;

    const mask = viewMasks.find(m => m.id === texture.maskId);
    if (!mask || !mask.bounds) return;

    if (isCtrlPressed) {
      // Ctrl + 滚轮 = 旋转
      const rotationChange = e.deltaY > 0 ? -15 : 15; // 每次旋转15度
      const newRotation = (texture.rotation + rotationChange) % 360;

      dispatch(updateViewTexture({
        view,
        texture: { ...texture, rotation: newRotation }
      }));

      console.log(`贴图旋转: ${newRotation}°`);
    } else {
      // 普通滚轮 = 缩放
      const scaleChange = e.deltaY > 0 ? -0.1 : 0.1;
      const newScale = Math.max(0.1, Math.min(3, texture.scale + scaleChange));

      dispatch(updateViewTexture({
        view,
        texture: { ...texture, scale: newScale }
      }));

      console.log(`贴图缩放: ${(newScale * 100).toFixed(0)}%`);
    }
  };

  const handleCanvasMouseUp = () => {
    // 结束贴图拖拽
    if (isDraggingTexture) {
      setIsDraggingTexture(false);
      setTextureMode('none');
      dragStartRef.current = null;
      return;
    }

    if (isDrawingMask && maskStartPoint && !isCreatingMask) {
      return; // 已经在处理中，避免重复
    }

    if (isDrawingMask && maskStartPoint) {
      if (currentTool === 'rectangle' && currentMaskRect && currentMaskRect.width > 10 && currentMaskRect.height > 10) {
        // 防止重复创建
        if (isCreatingMask) {
          const canvas = canvasRef.current;
          if (!canvas) {
            resetMaskState();
            return;
          }

          const normalizedBounds = {
            minX: currentMaskRect.x / canvas.width,
            minY: currentMaskRect.y / canvas.height,
            maxX: (currentMaskRect.x + currentMaskRect.width) / canvas.width,
            maxY: (currentMaskRect.y + currentMaskRect.height) / canvas.height
          };

          // 验证矩形区域是否主要在物体上
          if (!isRectangleOnObject(normalizedBounds.minX, normalizedBounds.minY,
                                  normalizedBounds.maxX - normalizedBounds.minX,
                                  normalizedBounds.maxY - normalizedBounds.minY)) {
            message.warning('蒙版区域必须主要覆盖3D物体，请重新绘制');
            console.log('矩形验证失败: 不在物体区域内');
            resetMaskState();
            return;
          }

          // 创建矩形的四个角点
          const rectanglePoints = [
            { x: normalizedBounds.minX, y: normalizedBounds.minY },
            { x: normalizedBounds.maxX, y: normalizedBounds.minY },
            { x: normalizedBounds.maxX, y: normalizedBounds.maxY },
            { x: normalizedBounds.minX, y: normalizedBounds.maxY }
          ];

          // 使用时间戳确保唯一ID
          const maskId = `mask_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

          dispatch(updateViewMask({
            view,
            mask: {
              id: maskId,
              points: rectanglePoints,
              type: 'rectangle',
              bounds: normalizedBounds
            }
          }));

          console.log('矩形蒙版已创建:', { id: maskId, bounds: normalizedBounds });
          message.success(`矩形蒙版创建成功 (${(currentMaskRect.width).toFixed(0)}x${(currentMaskRect.height).toFixed(0)}px)`);
        }
      }
    }

    resetMaskState();
  };

  // 重置蒙版创建状态的辅助函数
  const resetMaskState = () => {
    setIsDrawingMask(false);
    setIsCreatingMask(false);
    setMaskStartPoint(null);
    setCurrentMaskRect(null);
    setIsDraggingTexture(false);
    setDragStartPos(null);
  };

  const viewLabels = {
    front: '前视图',
    back: '后视图',
    left: '左视图',
    right: '右视图',
    top: '顶视图',
    bottom: '底视图'
  };

  return (
    <div className={`view-editor ${isSelected ? 'selected' : ''}`}>
      <div className="view-header">
        <Text strong>{viewLabels[view]}</Text>
        {isSelected && <Tag color="blue">选中</Tag>}
      </div>

      {/* 坐标位置面板 */}
      {isSelected && (
        <div style={{
          marginBottom: '4px',
          padding: '6px',
          backgroundColor: '#fafafa',
          border: '1px solid #d9d9d9',
          borderRadius: '4px',
          fontSize: '11px'
        }}>
          {/* 鼠标坐标 - 已禁用 */}
          {/* currentMousePos && (
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '2px',
              padding: '2px 4px',
              backgroundColor: isPixelOnObject(currentMousePos.x, currentMousePos.y) ? '#f6ffed' : '#fff2f0',
              borderRadius: '2px'
            }}>
              <Text strong style={{ fontSize: '11px' }}>鼠标位置:</Text>
              <Text style={{ fontSize: '11px', fontFamily: 'monospace' }}>
                X: {(currentMousePos.x * 100).toFixed(1)}% | Y: {(currentMousePos.y * 100).toFixed(1)}%
                <span style={{
                  marginLeft: '4px',
                  color: isPixelOnObject(currentMousePos.x, currentMousePos.y) ? '#52c41a' : '#ff4d4f'
                }}>
                  {isPixelOnObject(currentMousePos.x, currentMousePos.y) ? '✓' : '✗'}
                </span>
              </Text>
            </div>
          ) */}

          {/* 绘制蒙版状态 */}
          {isDrawingMask && maskStartPoint && currentMousePos && (
            <div style={{
              padding: '3px 4px',
              backgroundColor: '#e6f7ff',
              borderRadius: '2px',
              marginBottom: '4px'
            }}>
              <Text strong style={{ fontSize: '10px', color: '#1890ff' }}>正在绘制蒙版:</Text>
              <div style={{ fontSize: '10px', fontFamily: 'monospace', marginTop: '2px' }}>
                起点: X:{(maskStartPoint.x * 100).toFixed(1)}% Y:{(maskStartPoint.y * 100).toFixed(1)}%
              </div>
              <div style={{ fontSize: '10px', fontFamily: 'monospace' }}>
                尺寸: W:{(Math.abs(currentMousePos.x - maskStartPoint.x) * 100).toFixed(1)}% H:{(Math.abs(currentMousePos.y - maskStartPoint.y) * 100).toFixed(1)}%
              </div>
            </div>
          )}

          {/* 蒙版坐标列表 - 已禁用 */}
          {/* viewMasks.length > 0 && (
            <div style={{ marginBottom: '4px' }}>
              <Text strong style={{ fontSize: '10px' }}>蒙版坐标 ({viewMasks.length}个):</Text>
              {viewMasks.map((mask, index) => (
                mask.bounds && (
                  <div key={mask.id} style={{
                    fontSize: '10px',
                    fontFamily: 'monospace',
                    padding: '1px 4px',
                    backgroundColor: index % 2 === 0 ? '#f5f5f5' : 'transparent',
                    borderRadius: '2px'
                  }}>
                    #{index + 1}: X:{(mask.bounds.minX * 100).toFixed(1)}%~{(mask.bounds.maxX * 100).toFixed(1)}%
                    Y:{(mask.bounds.minY * 100).toFixed(1)}%~{(mask.bounds.maxY * 100).toFixed(1)}%
                    <span style={{ color: '#666' }}>
                      {' '}[{((mask.bounds.maxX - mask.bounds.minX) * 100).toFixed(1)}%×{((mask.bounds.maxY - mask.bounds.minY) * 100).toFixed(1)}%]
                    </span>
                  </div>
                )
              ))}
            </div>
          ) */}

          {/* 贴图坐标列表 - 已禁用 */}
          {/* currentViewTextures.length > 0 && (
            <div>
              <Text strong style={{ fontSize: '10px' }}>贴图坐标 ({currentViewTextures.length}个):</Text>
              {currentViewTextures.map((texture, index) => {
                const mask = viewMasks.find(m => m.id === texture.maskId);
                const isSelected = texture.id === selectedTextureId;
                return (
                  <div key={texture.id} style={{
                    fontSize: '10px',
                    fontFamily: 'monospace',
                    padding: '2px 4px',
                    backgroundColor: isSelected ? '#e6f7ff' : (index % 2 === 0 ? '#f5f5f5' : 'transparent'),
                    borderRadius: '2px',
                    border: isSelected ? '1px solid #91d5ff' : 'none'
                  }}>
                    #{index + 1}:
                    {mask && mask.bounds ? (
                      <>
                        <div>相对: X:{(texture.x * 100).toFixed(1)}% Y:{(texture.y * 100).toFixed(1)}%</div>
                        <div>绝对: X:{((mask.bounds.minX + texture.x * (mask.bounds.maxX - mask.bounds.minX)) * 100).toFixed(1)}%
                        Y:{((mask.bounds.minY + texture.y * (mask.bounds.maxY - mask.bounds.minY)) * 100).toFixed(1)}%</div>
                        <div style={{ color: '#666' }}>
                          缩放:{(texture.scale * 100).toFixed(0)}% 旋转:{texture.rotation.toFixed(0)}°
                          {isSelected && <span style={{ color: '#1890ff' }}> [选中]</span>}
                        </div>
                      </>
                    ) : (
                      <span style={{ color: '#ff4d4f' }}>无效蒙版</span>
                    )
                  </div>
                );
              })}
            </div>
          ) */}
        </div>
      )}
      <canvas
        ref={canvasRef}
        className="view-canvas"
        onMouseDown={handleCanvasMouseDown}
        onMouseMove={(e) => {
          // 处理蒙版绘制和贴图拖拽
          handleCanvasMouseMove(e);

          // 实时检测鼠标是否在物体区域内，更新鼠标样式
          if (isSelected && editMode === 'mask' && !isDrawingMask) {
            const canvas = canvasRef.current;
            if (canvas && imageDataRef.current) {
              const rect = canvas.getBoundingClientRect();
              const x = (e.clientX - rect.left) / canvas.width;
              const y = (e.clientY - rect.top) / canvas.height;

              const isOnObject = isPixelOnObject(x, y);
              canvas.style.cursor = isOnObject ? 'crosshair' : 'not-allowed';
            }
          }
        }}
        onMouseUp={handleCanvasMouseUp}
        onMouseLeave={handleCanvasMouseUp}
        onWheel={handleCanvasWheel}
        style={{
          cursor: isSelected
            ? (editMode === 'mask' ? 'crosshair' :
               editMode === 'texture' && textureMode === 'move' ? 'move' :
               editMode === 'texture' && textureMode === 'resize' ? 'nw-resize' :
               editMode === 'texture' && textureMode === 'rotate' ? 'grab' :
               editMode === 'texture' && textureHovered ? 'pointer' : 'default')
            : 'pointer',
          border: isSelected ? '2px solid #1890ff' : '1px solid #d9d9d9',
          width: '100%',
          maxWidth: '200px',
          height: 'auto',
          aspectRatio: '1/1'
        }}
      />
      {isSelected && (
        <div className="view-controls">
          <Segmented
            size="small"
            value={editMode}
            onChange={setEditMode}
            options={[
              { label: '蒙版', value: 'mask' },
              { label: '贴图', value: 'texture' }
            ]}
          />
          {editMode === 'texture' && selectedTextureId && (
            <div style={{ marginTop: '8px' }}>
              <div style={{ fontSize: '12px', marginBottom: '4px' }}>
                贴图调整:
                <Switch
                  size="small"
                  checked={showGrid}
                  onChange={setShowGrid}
                  style={{ marginLeft: '8px' }}
                />
                <span style={{ fontSize: '10px', marginLeft: '4px' }}>网格</span>
              </div>
              <Space direction="vertical" size="small" style={{ width: '100%' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px' }}>缩放:</span>
                    <span style={{ fontSize: '10px', color: '#666' }}>
                      {((currentViewTextures.find(t => t.id === selectedTextureId)?.scale || 1) * 100).toFixed(0)}%
                    </span>
                  </div>
                  <Slider
                    size="small"
                    min={0.1}
                    max={2.0}
                    step={0.05}
                    value={currentViewTextures.find(t => t.id === selectedTextureId)?.scale || 1}
                    onChange={(value) => {
                      const texture = currentViewTextures.find(t => t.id === selectedTextureId);
                      if (texture) {
                        dispatch(updateViewTexture({
                          view,
                          texture: { ...texture, scale: value }
                        }));
                      }
                    }}
                    tooltip={{
                      formatter: (value) => `${((value || 1) * 100).toFixed(0)}%`
                    }}
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px' }}>旋转:</span>
                    <span style={{ fontSize: '10px', color: '#666' }}>
                      {currentViewTextures.find(t => t.id === selectedTextureId)?.rotation || 0}°
                    </span>
                  </div>
                  <Slider
                    size="small"
                    min={0}
                    max={360}
                    step={5}
                    value={currentViewTextures.find(t => t.id === selectedTextureId)?.rotation || 0}
                    onChange={(value) => {
                      const texture = currentViewTextures.find(t => t.id === selectedTextureId);
                      if (texture) {
                        dispatch(updateViewTexture({
                          view,
                          texture: { ...texture, rotation: value }
                        }));
                      }
                    }}
                    tooltip={{
                      formatter: (value) => `${value || 0}°`
                    }}
                  />
                </div>
                <div style={{ marginTop: '4px' }}>
                  <Space size="small">
                    <Button
                      size="small"
                      onClick={() => {
                        const texture = currentViewTextures.find(t => t.id === selectedTextureId);
                        if (texture) {
                          dispatch(updateViewTexture({
                            view,
                            texture: { ...texture, scale: 1, rotation: 0 }
                          }));
                        }
                      }}
                      style={{ fontSize: '10px', padding: '2px 6px' }}
                    >
                      重置
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        const texture = currentViewTextures.find(t => t.id === selectedTextureId);
                        if (texture) {
                          dispatch(updateViewTexture({
                            view,
                            texture: { ...texture, x: 0.5, y: 0.5 }
                          }));
                        }
                      }}
                      style={{ fontSize: '10px', padding: '2px 6px' }}
                    >
                      居中
                    </Button>
                  </Space>

                  {/* 精确坐标输入 */}
                  {(() => {
                    const texture = currentViewTextures.find(t => t.id === selectedTextureId);
                    if (!texture) return null;

                    return (
                      <div style={{ marginTop: '8px', fontSize: '10px' }}>
                        <Text style={{ fontSize: '10px' }}>精确坐标:</Text>
                        <div style={{ display: 'flex', gap: '4px', marginTop: '4px' }}>
                          <div style={{ flex: 1 }}>
                            <Text style={{ fontSize: '9px' }}>X%:</Text>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={(texture.x * 100).toFixed(1)}
                              onChange={(e) => {
                                const newX = Math.max(0, Math.min(1, parseFloat(e.target.value) / 100));
                                dispatch(updateViewTexture({
                                  view,
                                  texture: { ...texture, x: newX }
                                }));
                              }}
                              style={{
                                width: '100%',
                                fontSize: '9px',
                                padding: '1px 2px',
                                border: '1px solid #d9d9d9',
                                borderRadius: '2px'
                              }}
                            />
                          </div>
                          <div style={{ flex: 1 }}>
                            <Text style={{ fontSize: '9px' }}>Y%:</Text>
                            <input
                              type="number"
                              min="0"
                              max="100"
                              step="0.1"
                              value={(texture.y * 100).toFixed(1)}
                              onChange={(e) => {
                                const newY = Math.max(0, Math.min(1, parseFloat(e.target.value) / 100));
                                dispatch(updateViewTexture({
                                  view,
                                  texture: { ...texture, y: newY }
                                }));
                              }}
                              style={{
                                width: '100%',
                                fontSize: '9px',
                                padding: '1px 2px',
                                border: '1px solid #d9d9d9',
                                borderRadius: '2px'
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  <div style={{ marginTop: '6px', fontSize: '10px', color: '#999', lineHeight: '1.2' }}>
                    快捷键: Del删除 | Ctrl+R重置 | Ctrl+C居中
                  </div>
                </div>
              </Space>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const SixViewEditorSection: React.FC = () => {
  const dispatch = useDispatch();
  const [isCapturing, setIsCapturing] = useState(false);
  const [editMode, setEditMode] = useState<'texture' | 'mask'>('texture');
  const [selectedViewIndex, setSelectedViewIndex] = useState<number>(0);
  const [isBlending, setIsBlending] = useState(false);
  const [viewSeparationThreshold, setViewSeparationThreshold] = useState(0.8);
  const [selectedTextureId, setSelectedTextureId] = useState<string | null>(null);

  const modelId = useSelector((state: RootState) => state.model.modelId);
  const modelName = useSelector((state: RootState) => state.model.modelName);
  const sixViewCaptures = useSelector((state: RootState) => state.sixView.captures);
  const selectedView = useSelector((state: RootState) => state.sixView.selectedView);
  const currentTool = useSelector((state: RootState) => state.mask.currentTool);
  const viewMasks = useSelector((state: RootState) => state.sixView.viewMasks);
  const viewTextures = useSelector((state: RootState) => state.sixView.viewTextures);

  // 优化Redux状态监听 - 只在相关状态实际变化时触发
  const viewTexturesCount = useMemo(() => {
    return Object.values(viewTextures).reduce((total, textures) =>
      total + (textures?.length || 0), 0);
  }, [viewTextures]);

  const viewMasksCount = useMemo(() => {
    return Object.values(viewMasks).reduce((total, masks) =>
      total + (masks?.length || 0), 0);
  }, [viewMasks]);

  const rendererRef = useRef<SixViewRenderer | null>(null);
  const textureBlenderRef = useRef<TextureBlender | null>(null);

  useEffect(() => {
    if (!rendererRef.current) {
      rendererRef.current = new SixViewRenderer(512);
    }
    if (!textureBlenderRef.current) {
      textureBlenderRef.current = new TextureBlender();
    }

    return () => {
      if (rendererRef.current) {
        rendererRef.current.dispose();
        rendererRef.current = null;
      }
      if (textureBlenderRef.current) {
        textureBlenderRef.current.dispose();
        textureBlenderRef.current = null;
      }
    };
  }, []);

  const captureViews = useCallback(async (modelScene?: THREE.Object3D) => {
    if (!rendererRef.current) {
      return;
    }

    // 如果没有传入模型场景，尝试从当前3D视图获取
    if (!modelScene) {
      console.log('Waiting for 3D model scene to be available...');
      return;
    }

    setIsCapturing(true);

    try {
      console.log('Capturing views from 3D scene...');

      // 直接使用传入的模型场景进行六视图捕获
      rendererRef.current.setModel(modelScene);
      const captures = rendererRef.current.captureAllViews();

      dispatch(setSixViewCaptures(captures));
      message.success('六视图自动捕获成功');
    } catch (error) {
      console.error('Failed to capture views:', error);
      message.error('六视图捕获失败');
    } finally {
      setIsCapturing(false);
    }
  }, [dispatch]);

  // 监听模型场景更新，自动捕获视图
  useEffect(() => {
    const unsubscribe = modelManager.onSceneUpdate((scene) => {
      console.log('Model scene received, auto-capturing views...');
      captureViews(scene);
    });

    return () => {
      unsubscribe();
    };
  }, [captureViews]);

  const handleViewSelect = (view: 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom') => {
    dispatch(setSelectedView(view));
  };

  const handleModeChange = (mode: 'texture' | 'mask') => {
    if (mode === 'texture' && selectedView) {
      // 检查选中视图是否有蒙版
      const selectedViewMasks = viewMasks[selectedView];
      if (!selectedViewMasks || selectedViewMasks.length === 0) {
        message.warning('请先在此视图中绘制蒙版区域');
        return;
      }
    }
    setEditMode(mode);
    if (mode === 'mask') {
      message.info('选择一个视图开始绘制蒙版');
    } else {
      message.info('在蒙版区域内添加和调整贴图');
    }
  };

  const maskTools = [
    { key: 'rectangle', label: '矩形', icon: <BorderOutlined /> },
    { key: 'circle', label: '圆形', icon: <RadiusSettingOutlined /> },
    { key: 'freehand', label: '自由绘制', icon: <EditOutlined /> }
  ];

  const uploadProps = {
    name: 'texture',
    action: '/api/upload/texture',
    accept: '.jpg,.jpeg,.png,.webp',
    showUploadList: false,
    beforeUpload: (file: File) => {
      const isImage = file.type.startsWith('image/');
      if (!isImage) {
        message.error('只支持图片格式文件');
        return false;
      }

      const isLt10M = file.size / 1024 / 1024 < 10;
      if (!isLt10M) {
        message.error('贴图文件不能超过10MB');
        return false;
      }

      dispatch(setUploading(true));
      return true;
    },
    onChange: (info: any) => {
      if (info.file.status === 'done') {
        dispatch(setUploading(false));
        if (info.file.response?.success) {
          const textureData = info.file.response.data;
          const uploadedTextureId = Date.now().toString();
          dispatch(addUploadedTexture({
            id: uploadedTextureId,
            name: textureData.filename,
            url: textureData.url,
            size: textureData.size,
            uploadTime: new Date().toISOString()
          }));

          if (selectedView) {
            console.log('贴图上传成功，开始处理...', { selectedView, textureData });

            // 获取选中视图的第一个蒙版
            const selectedViewMasks = viewMasks[selectedView] || [];
            console.log('当前视图的蒙版:', selectedViewMasks);

            if (selectedViewMasks.length > 0) {
              const targetMask = selectedViewMasks[0]; // 使用第一个蒙版
              console.log('使用蒙版:', targetMask);

              // 为此特定视图创建唯一的贴图ID
              const viewTextureId = `${uploadedTextureId}_${selectedView}`;
              const newTexture = {
                id: viewTextureId,
                maskId: targetMask.id, // 关联蒙版
                imageUrl: textureData.url,
                x: 0.5, // 蒙版中心
                y: 0.5,
                scale: 0.8, // 适中的初始大小
                rotation: 0
              };

              console.log('创建新贴图:', newTexture);

              console.log('准备dispatch updateViewTexture action:', {
                view: selectedView,
                texture: newTexture
              });

              dispatch(updateViewTexture({
                view: selectedView,
                texture: newTexture
              }));

              // 自动选中新上传的贴图
              setSelectedTextureId(viewTextureId);

              // 验证Redux状态是否更新
              setTimeout(() => {
                // 从store中获取最新状态
                console.log('dispatch后的viewTextures状态, 全局:', viewTextures);
                console.log('dispatch后的viewTextures状态, 当前视图:', viewTextures[selectedView] || []);
                console.log('自动选中贴图ID:', newTexture.id);
              }, 100);

              message.success('贴图已添加到蒙版区域，现在可以进行编辑');
            } else {
              console.error('没有找到蒙版区域');
              message.error('请先创建蒙版区域');
            }
          }
        }
      } else if (info.file.status === 'error') {
        dispatch(setUploading(false));
        dispatch(setUploadError('贴图上传失败'));
        message.error('贴图上传失败');
      }
    }
  };

  // 优化的纹理融合功能 - 使用memoized状态检查
  const canBlendTextures = useMemo(() => {
    return sixViewCaptures.length > 0 && viewTexturesCount > 0;
  }, [sixViewCaptures.length, viewTexturesCount]);

  const handleBlendTextures = useCallback(async () => {
    if (!textureBlenderRef.current) {
      message.error('纹理融合器未初始化');
      return;
    }

    if (!canBlendTextures) {
      if (sixViewCaptures.length === 0) {
        message.error('请先捕获六视图');
      } else {
        message.error('请先在视图中添加贴图');
      }
      return;
    }

    setIsBlending(true);

    try {
      console.log('开始纹理融合...');

      // 融合六视图纹理 - 使用用户配置的视图分离阈值
      const blendResult = await textureBlenderRef.current.blendSixViewTextures(
        sixViewCaptures,
        viewMasks,
        viewTextures,
        1024,
        viewSeparationThreshold // 可配置的视图分离阈值，确保贴图只出现在选中的视图中
      );

      // 获取当前3D模型场景
      const currentScene = modelManager.getCurrentScene();
      if (currentScene) {
        // 应用融合后的纹理到3D模型
        textureBlenderRef.current.applyBlendedTextureToModel(
          currentScene,
          blendResult.texture
        );

        message.success('纹理融合完成！已应用到3D模型');

        // 可以选择性地保存融合后的纹理
        const link = document.createElement('a');
        link.download = 'blended_texture.png';
        link.href = blendResult.canvas.toDataURL();
        // link.click(); // 自动下载（可选）

        console.log('纹理融合完成，已应用到模型');
      } else {
        message.error('未找到3D模型，无法应用纹理');
      }

    } catch (error) {
      console.error('纹理融合失败:', error);
      message.error('纹理融合失败: ' + (error as Error).message);
    } finally {
      setIsBlending(false);
    }
  }, [canBlendTextures, sixViewCaptures, viewMasks, viewTextures]);

  const viewOrder: ('front' | 'back' | 'left' | 'right' | 'top' | 'bottom')[] =
    ['front', 'back', 'left', 'right', 'top', 'bottom'];

  return (
    <Card
      title={
        <Space>
          <CameraOutlined />
          <span>六视图编辑器</span>
        </Space>
      }
      className="six-view-editor-section"
      extra={
        isCapturing && (
          <Space>
            <Tag color="processing" icon={<CameraOutlined />}>
              正在捕获视图...
            </Tag>
          </Space>
        )
      }
    >
      <div className="editor-toolbar">
        <Space split={<Divider type="vertical" />}>
          <Segmented
            value={editMode}
            onChange={handleModeChange}
            options={[
              { label: '贴图模式', value: 'texture', icon: <CloudUploadOutlined /> },
              { label: '蒙版模式', value: 'mask', icon: <EditOutlined /> }
            ]}
          />

          {editMode === 'mask' && (
            <Space>
              {maskTools.map(tool => (
                <Button
                  key={tool.key}
                  type={currentTool === tool.key ? 'primary' : 'default'}
                  icon={tool.icon}
                  onClick={() => dispatch(setCurrentTool(tool.key as any))}
                  title={tool.key === 'rectangle' ? '拖拽绘制矩形蒙版' : tool.label}
                >
                  {tool.label}
                </Button>
              ))}
              <Tag color="blue" size="small">
                {currentTool === 'rectangle' ? '拖拽绘制矩形框' : '点击选择工具'}
              </Tag>
            </Space>
          )}

          {editMode === 'texture' && selectedView && (
            <>
              <Upload {...uploadProps} disabled={!selectedView || !viewMasks[selectedView] || (viewMasks[selectedView] && viewMasks[selectedView].length === 0)}>
                <Button
                  icon={<CloudUploadOutlined />}
                  disabled={!selectedView || !viewMasks[selectedView] || (viewMasks[selectedView] && viewMasks[selectedView].length === 0)}
                  title={(!selectedView || !viewMasks[selectedView] || (viewMasks[selectedView] && viewMasks[selectedView].length === 0)) ? "请先创建蒙版" : "上传贴图到蒙版区域"}
                >
                  上传贴图
                </Button>
              </Upload>

              {/* 应用到3D模型按钮 */}
              {selectedView && viewTextures[selectedView] && viewTextures[selectedView].length > 0 && (
                <Button
                  type="primary"
                  icon={<ThunderboltOutlined />}
                  onClick={() => {
                    console.log('应用贴图到3D模型', { view: selectedView, textures: viewTextures[selectedView] });
                    message.success(`已应用${selectedView}视图贴图到3D模型`);
                  }}
                  title="将当前视图的贴图应用到3D模型"
                >
                  应用到模型
                </Button>
              )}



              {(!selectedView || !viewMasks[selectedView] || (viewMasks[selectedView] && viewMasks[selectedView].length === 0)) && (
                <Tag color="warning" size="small">请先绘制蒙版</Tag>
              )}
            </>
          )}

          <Button
            icon={<ClearOutlined />}
            onClick={() => {
              dispatch(clearAllViewMasks());
              message.success('已清除所有蒙版');
            }}
          >
            清除蒙版
          </Button>

          <div style={{ width: '100%' }}>
            <div style={{ marginBottom: '8px' }}>
              <Text>视图分离强度: {(viewSeparationThreshold * 100).toFixed(0)}%</Text>
              <Slider
                min={0.5}
                max={0.95}
                step={0.05}
                value={viewSeparationThreshold}
                onChange={setViewSeparationThreshold}
                tooltip={{
                  formatter: (value) => `${((value || 0.8) * 100).toFixed(0)}% - ${value && value > 0.8 ? '严格分离' : '允许渗透'}`
                }}
                style={{ marginTop: '4px' }}
              />
              <Text type="secondary" style={{ fontSize: '12px' }}>
                {viewSeparationThreshold > 0.8 ? '严格模式：贴图仅显示在选中视图' : '宽松模式：允许贴图在相邻视图显示'}
              </Text>
            </div>

            <Button
              type="primary"
              icon={<ThunderboltOutlined />}
              loading={isBlending}
              onClick={handleBlendTextures}
              disabled={!canBlendTextures}
              title="将六个方向的贴图融合成完整的3D纹理"
              style={{ width: '100%' }}
            >
              {isBlending ? '融合中...' : '纹理融合'}
            </Button>
          </div>
        </Space>
      </div>

      {/* 贴图选择和控制区域 - 移到模式切换器下方 */}
      {editMode === 'texture' && selectedView && (
        <div style={{ marginTop: '16px' }}>
          {/* 贴图选择区域 */}
          <div style={{
            padding: '8px',
            background: '#f8f9fa',
            borderRadius: '4px',
            border: '1px solid #d9d9d9',
            marginBottom: '12px'
          }}>
            <div style={{ fontSize: '12px', fontWeight: 'bold', marginBottom: '8px', color: '#333' }}>
              📋 当前视图贴图列表
            </div>
            {(() => {
              const currentViewTextures = viewTextures[selectedView] || [];
              if (currentViewTextures.length === 0) {
                return (
                  <div style={{
                    textAlign: 'center',
                    color: '#666',
                    fontSize: '11px',
                    padding: '8px'
                  }}>
                    暂无贴图，请先上传贴图
                  </div>
                );
              }

              return (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                  {currentViewTextures.map((texture, index) => (
                    <div
                      key={texture.id}
                      onClick={() => setSelectedTextureId(texture.id)}
                      style={{
                        padding: '6px 8px',
                        fontSize: '11px',
                        borderRadius: '3px',
                        cursor: 'pointer',
                        backgroundColor: selectedTextureId === texture.id ? '#e6f7ff' : '#fff',
                        border: selectedTextureId === texture.id ? '1px solid #1890ff' : '1px solid #e8e8e8',
                        transition: 'all 0.2s'
                      }}
                    >
                      <div style={{ fontWeight: 'bold', color: selectedTextureId === texture.id ? '#1890ff' : '#333' }}>
                        🖼️ 贴图 #{index + 1}
                      </div>
                      <div style={{ fontSize: '10px', color: '#666', marginTop: '2px' }}>
                        位置: {(texture.x * 100).toFixed(0)}%, {(texture.y * 100).toFixed(0)}% |
                        缩放: {(texture.scale * 100).toFixed(0)}% |
                        旋转: {texture.rotation.toFixed(0)}°
                      </div>
                    </div>
                  ))}
                </div>
              );
            })()}
          </div>

          {/* 贴图控制面板 */}
          {selectedTextureId && (
            <div style={{
              padding: '12px',
              background: '#000000',
              borderRadius: '4px',
              border: '1px solid #444444'
            }}>
              <div style={{ color: '#ffffff', fontSize: '13px', fontWeight: 'bold', marginBottom: '8px' }}>
                🎨 贴图控制
              </div>

              {(() => {
                const currentViewTextures = viewTextures[selectedView] || [];
                const texture = currentViewTextures.find(t => t.id === selectedTextureId);
                if (!texture) return null;

                return (
                  <>
                    {/* 方向移动按钮 */}
                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ color: '#cccccc', fontSize: '11px', marginBottom: '8px' }}>方向移动</div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px', width: '72px', margin: '0 auto' }}>
                        <div></div>
                        <Button
                          size="small"
                          style={{ width: '20px', height: '20px', padding: 0, fontSize: '10px' }}
                          onClick={() => {
                            const newY = Math.max(0, texture.y - 0.05);
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, y: newY }
                            }));
                          }}
                          title="向上移动"
                        >
                          ↑
                        </Button>
                        <div></div>

                        <Button
                          size="small"
                          style={{ width: '20px', height: '20px', padding: 0, fontSize: '10px' }}
                          onClick={() => {
                            const newX = Math.max(0, texture.x - 0.05);
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, x: newX }
                            }));
                          }}
                          title="向左移动"
                        >
                          ←
                        </Button>
                        <Button
                          size="small"
                          style={{ width: '20px', height: '20px', padding: 0, fontSize: '10px' }}
                          onClick={() => {
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, x: 0.5, y: 0.5 }
                            }));
                          }}
                          title="居中"
                        >
                          ●
                        </Button>
                        <Button
                          size="small"
                          style={{ width: '20px', height: '20px', padding: 0, fontSize: '10px' }}
                          onClick={() => {
                            const newX = Math.min(1, texture.x + 0.05);
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, x: newX }
                            }));
                          }}
                          title="向右移动"
                        >
                          →
                        </Button>

                        <div></div>
                        <Button
                          size="small"
                          style={{ width: '20px', height: '20px', padding: 0, fontSize: '10px' }}
                          onClick={() => {
                            const newY = Math.min(1, texture.y + 0.05);
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, y: newY }
                            }));
                          }}
                          title="向下移动"
                        >
                          ↓
                        </Button>
                        <div></div>
                      </div>
                    </div>

                    {/* 快速缩放按钮 */}
                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ color: '#cccccc', fontSize: '11px', marginBottom: '8px' }}>快速缩放</div>
                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                        <Button
                          size="small"
                          onClick={() => {
                            const newScale = Math.max(0.1, texture.scale - 0.1);
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, scale: newScale }
                            }));
                          }}
                          title="缩小"
                        >
                          -
                        </Button>
                        <Button
                          size="small"
                          onClick={() => {
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, scale: 1 }
                            }));
                          }}
                          title="重置大小"
                        >
                          1:1
                        </Button>
                        <Button
                          size="small"
                          onClick={() => {
                            const newScale = Math.min(3, texture.scale + 0.1);
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, scale: newScale }
                            }));
                          }}
                          title="放大"
                        >
                          +
                        </Button>
                      </div>
                    </div>

                    {/* 快速旋转按钮 */}
                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ color: '#cccccc', fontSize: '11px', marginBottom: '8px' }}>快速旋转</div>
                      <div style={{ display: 'flex', gap: '4px', justifyContent: 'center' }}>
                        <Button
                          size="small"
                          onClick={() => {
                            const newRotation = (texture.rotation - 15 + 360) % 360;
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, rotation: newRotation }
                            }));
                          }}
                          title="逆时针旋转15°"
                        >
                          ↺
                        </Button>
                        <Button
                          size="small"
                          onClick={() => {
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, rotation: 0 }
                            }));
                          }}
                          title="重置角度"
                        >
                          0°
                        </Button>
                        <Button
                          size="small"
                          onClick={() => {
                            const newRotation = (texture.rotation + 15) % 360;
                            dispatch(updateViewTexture({
                              view: selectedView,
                              texture: { ...texture, rotation: newRotation }
                            }));
                          }}
                          title="顺时针旋转15°"
                        >
                          ↻
                        </Button>
                      </div>
                    </div>

                    {/* 操作按钮 */}
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'space-between' }}>
                      <Button
                        size="small"
                        onClick={() => {
                          dispatch(updateViewTexture({
                            view: selectedView,
                            texture: { ...texture, x: 0.5, y: 0.5, scale: 1, rotation: 0 }
                          }));
                          message.success('贴图已重置');
                        }}
                        title="重置贴图位置、大小和旋转"
                      >
                        重置全部
                      </Button>
                      <Button
                        size="small"
                        danger
                        onClick={() => {
                          setSelectedTextureId(null);
                          message.success('贴图已删除');
                        }}
                        title="删除当前贴图"
                      >
                        删除
                      </Button>
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      <Divider />

      <div className="views-grid">
        {sixViewCaptures.length === 0 && !isCapturing ? (
          <div style={{
            textAlign: 'center',
            padding: '40px',
            color: '#999'
          }}>
            <CameraOutlined style={{ fontSize: '48px', marginBottom: '16px' }} />
            <div>请先上传3D模型，系统将自动生成六视图</div>
          </div>
        ) : (
          <Row gutter={[16, 16]}>
            {viewOrder.map((view, index) => (
              <Col key={view} xs={12} sm={8} md={8} lg={8} xl={8}>
                <ViewEditor
                  view={view}
                  capture={sixViewCaptures.find(c => c.view === view) || null}
                  isSelected={selectedView === view}
                  onSelect={() => handleViewSelect(view)}
                  selectedTextureId={selectedView === view ? selectedTextureId : null}
                  onTextureSelect={(textureId) => {
                    if (selectedView === view) {
                      setSelectedTextureId(textureId);
                    }
                  }}
                />
              </Col>
            ))}
          </Row>
        )}
      </div>

      <style jsx>{`
        .six-view-editor-section {
          margin-top: 16px;
        }

        .editor-toolbar {
          padding: 8px 0;
        }

        .views-grid {
          padding: 16px 0;
        }

        .view-editor {
          text-align: center;
          padding: 8px;
          border-radius: 4px;
          transition: all 0.3s;
        }

        .view-editor.selected {
          background-color: #f0f5ff;
        }

        .view-header {
          margin-bottom: 8px;
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 8px;
        }

        .view-canvas {
          display: block;
          margin: 0 auto;
          border-radius: 4px;
        }

        .view-controls {
          margin-top: 8px;
        }
      `}</style>
    </Card>
  );
};

export default SixViewEditorSection;