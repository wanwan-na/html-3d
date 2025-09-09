import React, { Suspense, useEffect, useRef } from 'react';
import { Empty, message } from 'antd';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment, Grid, PerspectiveCamera } from '@react-three/drei';
import { useSelector } from 'react-redux';
import { RootState } from '@store';
import * as THREE from 'three';

/**
 * GLB模型组件
 */
interface ModelProps {
  url: string;
}

const Model: React.FC<ModelProps> = ({ url }) => {
  const { scene, animations } = useGLTF(url);
  const modelRef = useRef<THREE.Group>(null);
  
  useEffect(() => {
    if (modelRef.current && scene) {
      // 计算模型包围盒，调整位置和缩放
      const box = new THREE.Box3().setFromObject(scene);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      
      // 将模型居中
      scene.position.sub(center);
      
      // 根据模型大小调整缩放
      const maxDimension = Math.max(size.x, size.y, size.z);
      if (maxDimension > 0) {
        const scaleFactor = 4 / maxDimension; // 调整到合适大小
        scene.scale.setScalar(scaleFactor);
      }
      
      console.log(`GLB模型加载成功！包围盒大小: ${size.x.toFixed(2)} x ${size.y.toFixed(2)} x ${size.z.toFixed(2)}`);
      console.log(`动画数量: ${animations.length}`);
    }
  }, [scene, animations]);

  return (
    <group ref={modelRef}>
      <primitive object={scene} />
    </group>
  );
};

/**
 * 加载中组件
 */
const LoadingFallback: React.FC = () => (
  <mesh>
    <boxGeometry args={[1, 1, 1]} />
    <meshStandardMaterial color="#1890ff" wireframe />
  </mesh>
);

/**
 * 3D场景查看器
 * 老王我写的真正3D渲染组件
 */
const Scene3DViewer: React.FC = () => {
  const { modelId, loading, modelName } = useSelector((state: RootState) => state.model);

  if (loading) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#1a1a1a',
        color: '#ffffff'
      }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: '48px', marginBottom: '16px' }}>🎨</div>
          <div>老王我正在加载3D模型...</div>
        </div>
      </div>
    );
  }

  if (!modelId) {
    return (
      <div style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#1a1a1a'
      }}>
        <Empty
          description="暂无3D模型"
          style={{ color: '#cccccc' }}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        >
          <div style={{ color: '#cccccc', marginTop: '16px' }}>
            请在左侧面板上传GLB格式的3D模型文件
          </div>
        </Empty>
      </div>
    );
  }

  // 构建GLB文件URL
  const modelUrl = `/uploads/glb/${modelId}.glb`;

  const handleError = (error: any) => {
    console.error('艹！GLB模型渲染失败:', error);
    message.error('GLB模型渲染失败，请检查文件格式');
  };

  return (
    <div style={{
      width: '100%',
      height: '100%',
      background: '#1a1a1a',
      position: 'relative'
    }}>
      <Canvas
        style={{ background: '#1a1a1a' }}
        onError={handleError}
        gl={{ antialias: true, alpha: false }}
        dpr={[1, 2]}
      >
        {/* 相机设置 */}
        <PerspectiveCamera makeDefault position={[5, 5, 5]} fov={60} />
        
        {/* 灯光设置 */}
        <ambientLight intensity={0.4} />
        <directionalLight 
          position={[10, 10, 5]} 
          intensity={1} 
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-far={50}
          shadow-camera-left={-10}
          shadow-camera-right={10}
          shadow-camera-top={10}
          shadow-camera-bottom={-10}
        />
        <pointLight position={[-10, -10, -10]} intensity={0.2} />
        
        {/* 环境贴图 */}
        <Environment preset="warehouse" />
        
        {/* 网格地面 */}
        <Grid 
          args={[20, 20]} 
          position={[0, -2, 0]}
          cellColor="#444444"
          sectionColor="#666666"
        />
        
        {/* GLB模型 */}
        <Suspense fallback={<LoadingFallback />}>
          <Model url={modelUrl} />
        </Suspense>
        
        {/* 相机控制器 */}
        <OrbitControls 
          enablePan={true}
          enableZoom={true}
          enableRotate={true}
          minDistance={1}
          maxDistance={20}
          target={[0, 0, 0]}
        />
      </Canvas>
      
      {/* 模型信息显示 */}
      {modelName && (
        <div style={{
          position: 'absolute',
          top: '16px',
          left: '16px',
          background: 'rgba(0, 0, 0, 0.7)',
          color: '#ffffff',
          padding: '8px 12px',
          borderRadius: '4px',
          fontSize: '14px',
          backdropFilter: 'blur(4px)'
        }}>
          📁 {modelName}
        </div>
      )}
      
      {/* 操作提示 */}
      <div style={{
        position: 'absolute',
        bottom: '16px',
        right: '16px',
        background: 'rgba(0, 0, 0, 0.7)',
        color: '#cccccc',
        padding: '8px 12px',
        borderRadius: '4px',
        fontSize: '12px',
        backdropFilter: 'blur(4px)'
      }}>
        🖱️ 左键旋转 | 🖱️ 右键平移 | 🖱️ 滚轮缩放
      </div>
    </div>
  );
};

export default Scene3DViewer;