import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Card, Button, Divider, Space, Slider, message } from 'antd';
import { ZoomInOutlined, ZoomOutOutlined, ReloadOutlined, EditOutlined, DragOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { RootState } from '@store';

/**
 * UV编辑器组件
 * 老王我写的UV展开和蒙版绘制组件
 */
const UVEditorSection: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textureImageRef = useRef<HTMLImageElement | null>(null);
  
  // 视图状态
  const [zoom, setZoom] = useState(100);
  
  // 绘制模式
  const [isDrawing, setIsDrawing] = useState(false);
  const [maskMode, setMaskMode] = useState(false);
  const [maskPath, setMaskPath] = useState<{x: number, y: number}[]>([]);
  
  // 贴图拖拽状态
  const [textureMode, setTextureMode] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{x: number, y: number} | null>(null);
  const [textureTransform, setTextureTransform] = useState({
    x: 0,
    y: 0,
    scale: 1,
    rotation: 0
  });
  
  const { nodes, meshes, selectedNodeId } = useSelector((state: RootState) => state.model);
  const { uploadedTextures, activeTextureId, textureSettings } = useSelector((state: RootState) => state.texture);

  // 绘制UV展开图
  const drawUVLayout = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // 清空画布
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // 设置画布背景
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 绘制UV网格
    drawUVGrid(ctx, canvas.width, canvas.height);
    
    // 如果有选中的节点，绘制对应的UV映射
    if (selectedNodeId) {
      drawSelectedNodeUV(ctx, canvas.width, canvas.height);
    } else {
      // 绘制所有UV映射的概览
      drawAllUVMappings(ctx, canvas.width, canvas.height);
    }
    
    // 绘制贴图（如果有选中的贴图）
    if (activeTextureId && textureImageRef.current) {
      drawTexture(ctx, canvas.width, canvas.height);
    }
    
    // 绘制蒙版路径
    if (maskPath.length > 0) {
      drawMaskPath(ctx, maskPath);
    }
  }, [selectedNodeId, maskPath, zoom, activeTextureId, textureTransform]);

  // 绘制UV网格
  const drawUVGrid = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const gridSize = 20 * (zoom / 100);
    
    ctx.strokeStyle = '#404040';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 2]);
    
    // 绘制垂直线
    for (let x = 0; x <= width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    
    // 绘制水平线
    for (let y = 0; y <= height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    
    ctx.setLineDash([]);
    
    // 绘制主要边界线 (UV边界 0-1)
    ctx.strokeStyle = '#666666';
    ctx.lineWidth = 2;
    
    const uvSize = Math.min(width, height) - 40;
    const offsetX = (width - uvSize) / 2;
    const offsetY = (height - uvSize) / 2;
    
    ctx.strokeRect(offsetX, offsetY, uvSize, uvSize);
    
    // 绘制UV坐标标记
    ctx.fillStyle = '#888888';
    ctx.font = '12px monospace';
    ctx.fillText('(0,0)', offsetX - 30, offsetY + uvSize + 15);
    ctx.fillText('(1,0)', offsetX + uvSize - 20, offsetY + uvSize + 15);
    ctx.fillText('(0,1)', offsetX - 30, offsetY + 15);
    ctx.fillText('(1,1)', offsetX + uvSize - 20, offsetY + 15);
  };

  // 绘制选中节点的UV映射（使用真实UV数据）
  const drawSelectedNodeUV = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const selectedNode = nodes.find(n => n.id === selectedNodeId);
    if (!selectedNode || !selectedNode.mesh) return;

    const mesh = meshes.find(m => m.id === selectedNode.mesh?.replace('mesh_', ''));
    if (!mesh) return;

    ctx.strokeStyle = '#1890ff';
    ctx.lineWidth = 1.5;
    
    const uvSize = Math.min(width, height) - 40;
    const offsetX = (width - uvSize) / 2;
    const offsetY = (height - uvSize) / 2;
    
    // 绘制真实的UV三角形数据
    mesh.primitives.forEach((primitive, index) => {
      if (primitive.uvCoordinates && primitive.indices && primitive.attributes.includes('TEXCOORD_0')) {
        const { uvCoordinates, indices } = primitive;
        
        console.log(`绘制网格UV数据: ${uvCoordinates.length} 个UV点, ${indices.length} 个索引`);
        
        // 绘制三角形
        for (let i = 0; i < indices.length; i += 3) {
          const i0 = indices[i];
          const i1 = indices[i + 1];
          const i2 = indices[i + 2];
          
          if (i0 < uvCoordinates.length && i1 < uvCoordinates.length && i2 < uvCoordinates.length) {
            const uv0 = uvCoordinates[i0];
            const uv1 = uvCoordinates[i1];
            const uv2 = uvCoordinates[i2];
            
            // 转换UV坐标到画布坐标
            const x0 = offsetX + uv0.u * uvSize;
            const y0 = offsetY + (1 - uv0.v) * uvSize; // 翻转V坐标
            const x1 = offsetX + uv1.u * uvSize;
            const y1 = offsetY + (1 - uv1.v) * uvSize;
            const x2 = offsetX + uv2.u * uvSize;
            const y2 = offsetY + (1 - uv2.v) * uvSize;
            
            // 绘制三角形边线
            ctx.beginPath();
            ctx.moveTo(x0, y0);
            ctx.lineTo(x1, y1);
            ctx.lineTo(x2, y2);
            ctx.closePath();
            ctx.stroke();
            
            // 填充半透明色彩
            ctx.fillStyle = `hsla(${200 + index * 30}, 60%, 50%, 0.08)`;
            ctx.fill();
          }
        }
        
        // 绘制UV边界轮廓（连接外边缘的线）
        ctx.strokeStyle = '#52c41a';
        ctx.lineWidth = 2;
        drawUVOutline(ctx, uvCoordinates, indices, offsetX, offsetY, uvSize);
      }
    });
  };

  // 绘制UV轮廓
  const drawUVOutline = (
    ctx: CanvasRenderingContext2D, 
    uvCoordinates: {u: number, v: number}[], 
    indices: number[], 
    offsetX: number, 
    offsetY: number, 
    uvSize: number
  ) => {
    // 找到UV边界边缘（简化版本 - 绘制包围框）
    let minU = 1, maxU = 0, minV = 1, maxV = 0;
    
    uvCoordinates.forEach(uv => {
      minU = Math.min(minU, uv.u);
      maxU = Math.max(maxU, uv.u);
      minV = Math.min(minV, uv.v);
      maxV = Math.max(maxV, uv.v);
    });
    
    // 绘制UV包围框
    const x1 = offsetX + minU * uvSize;
    const y1 = offsetY + (1 - maxV) * uvSize;
    const x2 = offsetX + maxU * uvSize;
    const y2 = offsetY + (1 - minV) * uvSize;
    
    ctx.beginPath();
    ctx.rect(x1, y1, x2 - x1, y2 - y1);
    ctx.stroke();
  };

  // 绘制所有UV映射概览（使用真实数据）
  const drawAllUVMappings = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.strokeStyle = '#666666';
    ctx.lineWidth = 0.5;
    
    const uvSize = Math.min(width, height) - 40;
    const offsetX = (width - uvSize) / 2;
    const offsetY = (height - uvSize) / 2;
    
    // 绘制所有网格的UV映射概览
    meshes.forEach((mesh, meshIndex) => {
      mesh.primitives.forEach((primitive, primIndex) => {
        if (primitive.uvCoordinates && primitive.indices && primitive.attributes.includes('TEXCOORD_0')) {
          const { uvCoordinates, indices } = primitive;
          
          // 只绘制部分三角形以提高性能
          const maxTriangles = Math.min(Math.floor(indices.length / 3), 200);
          
          for (let i = 0; i < maxTriangles * 3; i += 3) {
            const i0 = indices[i];
            const i1 = indices[i + 1];
            const i2 = indices[i + 2];
            
            if (i0 < uvCoordinates.length && i1 < uvCoordinates.length && i2 < uvCoordinates.length) {
              const uv0 = uvCoordinates[i0];
              const uv1 = uvCoordinates[i1];
              const uv2 = uvCoordinates[i2];
              
              const x0 = offsetX + uv0.u * uvSize;
              const y0 = offsetY + (1 - uv0.v) * uvSize;
              const x1 = offsetX + uv1.u * uvSize;
              const y1 = offsetY + (1 - uv1.v) * uvSize;
              const x2 = offsetX + uv2.u * uvSize;
              const y2 = offsetY + (1 - uv2.v) * uvSize;
              
              ctx.beginPath();
              ctx.moveTo(x0, y0);
              ctx.lineTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.closePath();
              ctx.stroke();
              
              ctx.fillStyle = `hsla(${meshIndex * 60 + primIndex * 20}, 40%, 40%, 0.03)`;
              ctx.fill();
            }
          }
        }
      });
    });
    
    // 绘制提示信息
    if (meshes.length === 0) {
      ctx.fillStyle = '#888888';
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('请先上传GLB模型', width / 2, height / 2 - 10);
      ctx.fillText('然后选择要编辑的节点', width / 2, height / 2 + 15);
    }
  };

  // 绘制贴图
  const drawTexture = (ctx: CanvasRenderingContext2D, canvasWidth: number, canvasHeight: number) => {
    const image = textureImageRef.current;
    if (!image) return;

    const uvSize = Math.min(canvasWidth, canvasHeight) - 40;
    const offsetX = (canvasWidth - uvSize) / 2;
    const offsetY = (canvasHeight - uvSize) / 2;
    
    // 应用贴图变换
    ctx.save();
    
    // 计算贴图位置和尺寸
    const textureSize = uvSize * textureTransform.scale * textureSettings.scale;
    const textureX = offsetX + textureTransform.x + (uvSize - textureSize) / 2;
    const textureY = offsetY + textureTransform.y + (uvSize - textureSize) / 2;
    
    // 设置透明度
    ctx.globalAlpha = textureSettings.opacity;
    
    // 如果有蒙版路径，设置剪切区域
    if (maskPath.length > 2) {
      ctx.beginPath();
      maskPath.forEach((point, index) => {
        if (index === 0) {
          ctx.moveTo(point.x, point.y);
        } else {
          ctx.lineTo(point.x, point.y);
        }
      });
      ctx.closePath();
      ctx.clip();
    }
    
    // 应用旋转
    if (textureSettings.rotation !== 0) {
      const centerX = textureX + textureSize / 2;
      const centerY = textureY + textureSize / 2;
      
      ctx.translate(centerX, centerY);
      ctx.rotate(textureSettings.rotation * Math.PI / 180);
      ctx.translate(-centerX, -centerY);
    }
    
    // 绘制贴图
    ctx.drawImage(
      image,
      textureX,
      textureY,
      textureSize,
      textureSize
    );
    
    // 绘制贴图边框（拖拽模式下）
    if (textureMode) {
      ctx.strokeStyle = '#00ff00';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(textureX, textureY, textureSize, textureSize);
      ctx.setLineDash([]);
      
      // 绘制控制点
      const handleSize = 8;
      ctx.fillStyle = '#00ff00';
      
      // 四个角的控制点
      const corners = [
        { x: textureX, y: textureY },
        { x: textureX + textureSize, y: textureY },
        { x: textureX + textureSize, y: textureY + textureSize },
        { x: textureX, y: textureY + textureSize }
      ];
      
      corners.forEach(corner => {
        ctx.fillRect(
          corner.x - handleSize / 2,
          corner.y - handleSize / 2,
          handleSize,
          handleSize
        );
      });
    }
    
    ctx.restore();
  };

  // 绘制蒙版路径
  const drawMaskPath = (ctx: CanvasRenderingContext2D, path: {x: number, y: number}[]) => {
    if (path.length < 2) return;

    ctx.strokeStyle = '#ff4d4f';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    
    ctx.beginPath();
    path.forEach((point, index) => {
      if (index === 0) {
        ctx.moveTo(point.x, point.y);
      } else {
        ctx.lineTo(point.x, point.y);
      }
    });
    
    // 如果路径闭合
    if (path.length > 2) {
      ctx.closePath();
    }
    
    ctx.stroke();
    ctx.setLineDash([]);
    
    // 绘制路径点
    ctx.fillStyle = '#ff4d4f';
    path.forEach(point => {
      ctx.beginPath();
      ctx.arc(point.x, point.y, 4, 0, 2 * Math.PI);
      ctx.fill();
    });
  };


  // 处理鼠标事件
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (textureMode && activeTextureId) {
      // 贴图拖拽模式
      setIsDragging(true);
      setDragStart({ x, y });
    } else if (maskMode) {
      // 蒙版绘制模式
      setIsDrawing(true);
      setMaskPath([{ x, y }]);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    if (isDragging && dragStart && textureMode && activeTextureId) {
      // 贴图拖拽
      const deltaX = x - dragStart.x;
      const deltaY = y - dragStart.y;
      
      setTextureTransform(prev => ({
        ...prev,
        x: prev.x + deltaX,
        y: prev.y + deltaY
      }));
      
      setDragStart({ x, y });
    } else if (isDrawing && maskMode) {
      // 蒙版绘制
      setMaskPath(prev => [...prev, { x, y }]);
    }
  };

  const handleMouseUp = () => {
    if (isDragging && textureMode) {
      setIsDragging(false);
      setDragStart(null);
      message.info('贴图位置已更新');
    } else if (isDrawing && maskPath.length > 2) {
      message.success(`蒙版区域创建成功！包含 ${maskPath.length} 个控制点`);
      setIsDrawing(false);
    } else {
      setIsDrawing(false);
    }
  };

  // 清除蒙版
  const clearMask = () => {
    setMaskPath([]);
    message.info('蒙版已清除');
  };

  // 重置视图
  const resetView = () => {
    setZoom(100);
    message.info('视图已重置');
  };

  // 加载贴图图片
  useEffect(() => {
    if (activeTextureId) {
      const activeTexture = uploadedTextures.find(t => t.id === activeTextureId);
      if (activeTexture) {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.onload = () => {
          textureImageRef.current = image;
          drawUVLayout(); // 重新绘制以显示贴图
        };
        image.onerror = () => {
          console.error('贴图加载失败:', activeTexture.url);
          message.error('贴图加载失败');
        };
        image.src = activeTexture.url;
      }
    } else {
      textureImageRef.current = null;
    }
  }, [activeTextureId, uploadedTextures]);

  // 重新绘制
  useEffect(() => {
    drawUVLayout();
  }, [drawUVLayout]);

  const selectedNode = nodes.find(n => n.id === selectedNodeId);
  const activeTexture = uploadedTextures.find(t => t.id === activeTextureId);

  return (
    <Card 
      title="🎨 UV贴图编辑" 
      size="small"
      style={{ background: '#404040', borderColor: '#555555' }}
      headStyle={{ color: '#ffffff', borderBottom: '1px solid #555555' }}
      bodyStyle={{ padding: '12px' }}
    >
      {/* 工具栏 */}
      <div style={{ marginBottom: '12px' }}>
        <Space split={<Divider type="vertical" />} wrap>
          <Button
            type={maskMode ? 'primary' : 'default'}
            size="small"
            icon={<EditOutlined />}
            onClick={() => {
              setMaskMode(!maskMode);
              if (!maskMode) setTextureMode(false); // 退出贴图模式
            }}
          >
            {maskMode ? '退出绘制' : '绘制蒙版'}
          </Button>
          
          <Button
            type={textureMode ? 'primary' : 'default'}
            size="small"
            icon={<DragOutlined />}
            onClick={() => {
              setTextureMode(!textureMode);
              if (!textureMode) setMaskMode(false); // 退出蒙版模式
            }}
            disabled={!activeTextureId}
          >
            {textureMode ? '退出拖拽' : '拖拽贴图'}
          </Button>
          
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={() => {
              resetView();
              setTextureTransform({ x: 0, y: 0, scale: 1, rotation: 0 });
            }}
          >
            重置
          </Button>
          
          <Button
            size="small"
            danger
            onClick={clearMask}
            disabled={maskPath.length === 0}
          >
            清除蒙版
          </Button>
        </Space>
      </div>

      {/* 缩放控制 */}
      <div style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
        <ZoomOutOutlined style={{ color: '#888888' }} />
        <Slider
          style={{ flex: 1 }}
          min={50}
          max={200}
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
            📝 当前编辑: {selectedNode.name}
          </div>
          <div style={{ color: '#888888', fontSize: '11px' }}>
            类型: {selectedNode.type} | 网格: {selectedNode.mesh || '无'}
          </div>
        </div>
      )}

      {/* 当前贴图信息 */}
      {activeTexture && (
        <div style={{ marginBottom: '12px', padding: '8px', background: '#333333', borderRadius: '4px' }}>
          <div style={{ color: '#52c41a', fontSize: '12px' }}>
            🖼️ 当前贴图: {activeTexture.originalName}
          </div>
          <div style={{ color: '#888888', fontSize: '11px' }}>
            尺寸: {activeTexture.width}×{activeTexture.height} | 大小: {activeTexture.formattedSize}
          </div>
          {textureMode && (
            <div style={{ color: '#faad14', fontSize: '11px', marginTop: '4px' }}>
              🎯 拖拽模式：可以在UV区域内移动和调整贴图
            </div>
          )}
        </div>
      )}

      {/* UV画布 */}
      <canvas
        ref={canvasRef}
        width={300}
        height={300}
        style={{
          width: '100%',
          height: '300px',
          border: '2px solid #555555',
          borderRadius: '4px',
          cursor: textureMode ? 'move' : maskMode ? 'crosshair' : 'default',
          background: '#2a2a2a'
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />

      {/* 蒙版信息 */}
      {maskPath.length > 0 && (
        <div style={{ marginTop: '8px', fontSize: '12px', color: '#888888' }}>
          蒙版控制点: {maskPath.length} | 
          状态: {isDrawing ? '绘制中...' : '完成'}
        </div>
      )}

      {/* 操作提示 */}
      <div style={{ marginTop: '8px', fontSize: '11px', color: '#666666' }}>
        💡 点击左侧节点树选择要编辑的组件，然后在UV图上绘制蒙版区域
      </div>
    </Card>
  );
};

export default UVEditorSection;