import React, { useRef, useEffect, useState, useCallback } from 'react';
import { Card, Button, Divider, Space, Slider, message } from 'antd';
import { ZoomInOutlined, ZoomOutOutlined, ReloadOutlined, EditOutlined } from '@ant-design/icons';
import { useSelector } from 'react-redux';
import { RootState } from '@store';

/**
 * UV编辑器组件
 * 老王我写的UV展开和蒙版绘制组件
 */
const UVEditorSection: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoom, setZoom] = useState(100);
  const [isDrawing, setIsDrawing] = useState(false);
  const [maskMode, setMaskMode] = useState(false);
  const [maskPath, setMaskPath] = useState<{x: number, y: number}[]>([]);
  
  const { nodes, meshes, selectedNodeId } = useSelector((state: RootState) => state.model);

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
    
    // 绘制蒙版路径
    if (maskPath.length > 0) {
      drawMaskPath(ctx, maskPath);
    }
  }, [selectedNodeId, maskPath, zoom]);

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

  // 绘制选中节点的UV映射
  const drawSelectedNodeUV = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const selectedNode = nodes.find(n => n.id === selectedNodeId);
    if (!selectedNode || !selectedNode.mesh) return;

    const mesh = meshes.find(m => m.id === selectedNode.mesh?.replace('mesh_', ''));
    if (!mesh) return;

    ctx.strokeStyle = '#1890ff';
    ctx.lineWidth = 2;
    
    const uvSize = Math.min(width, height) - 40;
    const offsetX = (width - uvSize) / 2;
    const offsetY = (height - uvSize) / 2;
    
    // 绘制模拟的UV三角形（实际应该从GLB数据中获取UV坐标）
    mesh.primitives.forEach((primitive, index) => {
      if (primitive.attributes.includes('TEXCOORD_0')) {
        // 模拟UV坐标数据
        const uvTriangles = generateMockUVTriangles(primitive.vertexCount);
        
        uvTriangles.forEach(triangle => {
          ctx.beginPath();
          triangle.forEach((uv, i) => {
            const x = offsetX + uv.u * uvSize;
            const y = offsetY + (1 - uv.v) * uvSize; // 翻转V坐标
            
            if (i === 0) {
              ctx.moveTo(x, y);
            } else {
              ctx.lineTo(x, y);
            }
          });
          ctx.closePath();
          ctx.stroke();
          
          // 填充半透明色彩
          ctx.fillStyle = `hsla(${200 + index * 30}, 60%, 50%, 0.1)`;
          ctx.fill();
        });
      }
    });
  };

  // 绘制所有UV映射概览
  const drawAllUVMappings = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
    ctx.strokeStyle = '#666666';
    ctx.lineWidth = 1;
    ctx.fillStyle = '#333333';
    
    const uvSize = Math.min(width, height) - 40;
    const offsetX = (width - uvSize) / 2;
    const offsetY = (height - uvSize) / 2;
    
    // 绘制所有网格的UV映射概览
    meshes.forEach((mesh, meshIndex) => {
      mesh.primitives.forEach((primitive, primIndex) => {
        if (primitive.attributes.includes('TEXCOORD_0')) {
          const uvTriangles = generateMockUVTriangles(Math.min(primitive.vertexCount, 50)); // 限制数量
          
          uvTriangles.forEach(triangle => {
            ctx.beginPath();
            triangle.forEach((uv, i) => {
              const x = offsetX + uv.u * uvSize;
              const y = offsetY + (1 - uv.v) * uvSize;
              
              if (i === 0) {
                ctx.moveTo(x, y);
              } else {
                ctx.lineTo(x, y);
              }
            });
            ctx.closePath();
            ctx.stroke();
            
            ctx.fillStyle = `hsla(${meshIndex * 60 + primIndex * 20}, 40%, 40%, 0.05)`;
            ctx.fill();
          });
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

  // 生成模拟UV三角形数据
  const generateMockUVTriangles = (vertexCount: number): {u: number, v: number}[][] => {
    const triangles: {u: number, v: number}[][] = [];
    const triangleCount = Math.floor(vertexCount / 3);
    
    for (let i = 0; i < Math.min(triangleCount, 20); i++) {
      // 生成随机UV坐标（实际应该从GLB文件解析）
      const triangle = [
        { u: Math.random() * 0.8 + 0.1, v: Math.random() * 0.8 + 0.1 },
        { u: Math.random() * 0.8 + 0.1, v: Math.random() * 0.8 + 0.1 },
        { u: Math.random() * 0.8 + 0.1, v: Math.random() * 0.8 + 0.1 }
      ];
      triangles.push(triangle);
    }
    
    return triangles;
  };

  // 处理鼠标事件
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!maskMode) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setIsDrawing(true);
    setMaskPath([{ x, y }]);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !maskMode) return;
    
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    setMaskPath(prev => [...prev, { x, y }]);
  };

  const handleMouseUp = () => {
    if (isDrawing && maskPath.length > 2) {
      message.success(`蒙版区域创建成功！包含 ${maskPath.length} 个控制点`);
    }
    setIsDrawing(false);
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

  // 重新绘制
  useEffect(() => {
    drawUVLayout();
  }, [drawUVLayout]);

  const selectedNode = nodes.find(n => n.id === selectedNodeId);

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
            onClick={() => setMaskMode(!maskMode)}
          >
            {maskMode ? '退出绘制' : '绘制蒙版'}
          </Button>
          
          <Button
            size="small"
            icon={<ReloadOutlined />}
            onClick={resetView}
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
          cursor: maskMode ? 'crosshair' : 'default',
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