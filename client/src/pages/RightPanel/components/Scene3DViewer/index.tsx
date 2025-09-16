import React, { Suspense, useEffect, useRef } from 'react';
import { Empty, message } from 'antd';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, useGLTF, Environment, Grid, PerspectiveCamera } from '@react-three/drei';
import { useSelector } from 'react-redux';
import { RootState } from '@store';
import * as THREE from 'three';
import modelManager from '@utils/modelManager';

/**
 * GLB模型组件
 */
interface ModelProps {
  url: string;
}

const Model: React.FC<ModelProps> = ({ url }) => {
  const { scene, animations } = useGLTF(url);
  const modelRef = useRef<THREE.Group>(null);
  const { appliedTextures, uploadedTextures } = useSelector((state: RootState) => state.texture);
  const { viewTextures, viewMasks } = useSelector((state: RootState) => state.sixView);
  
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

      // 通知ModelManager模型已加载
      modelManager.setCurrentScene(scene);
    }
  }, [scene, animations]);

  // 应用贴图到模型
  useEffect(() => {
    if (!scene) {
      console.log('Scene not ready');
      return;
    }
    
    if (appliedTextures.length === 0) {
      console.log('No applied textures, restoring original materials');
      // 恢复原始材质
      scene.traverse((child) => {
        if (child instanceof THREE.Mesh && child.userData.originalMaterial) {
          child.material = child.userData.originalMaterial;
          console.log('Restored original material for mesh:', child.name);
        }
      });
      return;
    }

    console.log(`老王我开始应用 ${appliedTextures.length} 个贴图到3D模型...`, appliedTextures);

    // 遍历场景中的所有网格
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        console.log('Processing mesh:', child.name, 'Material type:', child.material.constructor.name);
        
        // 保存原始材质（如果还没保存的话）
        if (!child.userData.originalMaterial) {
          child.userData.originalMaterial = child.material;
          console.log('Saved original material for mesh:', child.name);
        }
        
        // 为每个网格应用第一个可用的贴图（简化实现）
        if (appliedTextures.length > 0) {
          const appliedTexture = appliedTextures[0]; // 使用第一个应用的贴图
          const textureFile = uploadedTextures.find(t => t.id === appliedTexture.textureId);
          
          if (textureFile) {
            console.log('Applying texture:', textureFile.originalName, 'to mesh:', child.name);
            // 加载贴图
            const loader = new THREE.TextureLoader();
            loader.load(
              textureFile.url,
              (texture) => {
                // 配置贴图 - 使用ClampToEdgeWrapping避免重复
                texture.wrapS = THREE.ClampToEdgeWrapping;
                texture.wrapT = THREE.ClampToEdgeWrapping;
                texture.flipY = false; // GLB模型通常不需要翻转
                
                // 应用贴图变换
                // 首先计算贴图在UV空间中的实际位置和大小
                let uvOffsetX = 0;
                let uvOffsetY = 0;
                let uvScale = appliedTexture.scale;
                
                // 如果有UV映射信息（蒙版区域），计算正确的UV变换
                if (appliedTexture.uvMapping) {
                  const { u1, v1, u2, v2 } = appliedTexture.uvMapping;
                  
                  // 蒙版区域的中心点
                  const maskCenterU = (u1 + u2) / 2;
                  const maskCenterV = (v1 + v2) / 2;
                  
                  // 蒙版区域的尺寸
                  const maskWidth = Math.abs(u2 - u1);
                  const maskHeight = Math.abs(v2 - v1);
                  
                  // 检查是否使用了新的相对坐标系统
                  if ('maskRelativeX' in appliedTexture.position) {
                    // 新的相对坐标系统：将相对坐标转换为UV坐标
                    const relativePos = appliedTexture.position as any;
                    uvOffsetX = maskCenterU + (relativePos.maskRelativeX * maskWidth / 2);
                    uvOffsetY = maskCenterV + (relativePos.maskRelativeY * maskHeight / 2);
                  } else {
                    // 旧的绝对坐标系统
                    uvOffsetX = maskCenterU + appliedTexture.position.x * maskWidth;
                    uvOffsetY = maskCenterV + appliedTexture.position.y * maskHeight;
                  }
                  
                  // 根据蒙版区域调整缩放
                  const maskMinSize = Math.min(maskWidth, maskHeight);
                  uvScale = appliedTexture.scale * maskMinSize;
                  
                  console.log('🎨 贴图UV变换:', {
                    maskCenter: { u: maskCenterU, v: maskCenterV },
                    maskSize: { width: maskWidth, height: maskHeight },
                    uvOffset: { x: uvOffsetX, y: uvOffsetY },
                    uvScale,
                    position: appliedTexture.position
                  });
                }
                
                // 设置贴图变换
                // 注意：repeat值越小，贴图显示越大（repeat=2表示贴图重复2次）
                texture.repeat.set(1/uvScale, 1/uvScale);
                texture.rotation = (appliedTexture.rotation * Math.PI) / 180;
                
                // 设置贴图中心点和偏移
                texture.center.set(uvOffsetX, uvOffsetY);
                texture.offset.set(
                  uvOffsetX - (1/uvScale)/2, 
                  uvOffsetY - (1/uvScale)/2
                );
                
                // 克隆材质以避免影响原始材质
                let material = child.material;
                if (Array.isArray(material)) {
                  console.log('Material is array, using first material');
                  material = material[0]; // 使用第一个材质
                }
                
                console.log('Original material type:', material.constructor.name);
                const newMaterial = material.clone();
                
                // 保存原始贴图用于混合
                const originalMap = newMaterial.map;
                console.log('Original texture exists:', !!originalMap);
                
                // 根据材质类型应用贴图混合
                if (newMaterial instanceof THREE.MeshStandardMaterial || 
                    newMaterial instanceof THREE.MeshBasicMaterial ||
                    newMaterial instanceof THREE.MeshPhongMaterial ||
                    newMaterial instanceof THREE.MeshLambertMaterial) {
                  
                  console.log('Blending texture with original on material:', newMaterial.constructor.name);
                  
                  if (originalMap) {
                    // 如果有原始纹理，使用叠加混合
                    // 保留原始纹理作为基础色彩贴图
                    newMaterial.map = originalMap;  // 保持原始纹理
                    
                    // 将新贴图设置为叠加层（使用不同的纹理通道）
                    if (newMaterial instanceof THREE.MeshStandardMaterial) {
                      // 使用lightMap实现最自然的混合效果
                      // lightMap与原始纹理相乘，产生很好的混合效果
                      newMaterial.lightMap = texture;
                      newMaterial.lightMapIntensity = 1.2; // 增强混合效果
                      
                      // 同时使用emissiveMap增加细节层次
                      newMaterial.emissiveMap = texture;
                      newMaterial.emissive = new THREE.Color(0.15, 0.15, 0.15); // 轻微的发光，增加层次感
                      
                      console.log('Applied texture as lightMap and emissiveMap for natural blending');
                      
                    } else if (newMaterial instanceof THREE.MeshPhongMaterial || 
                               newMaterial instanceof THREE.MeshLambertMaterial) {
                      // 对于Phong和Lambert材质，使用lightMap
                      newMaterial.lightMap = texture;
                      newMaterial.lightMapIntensity = 1.0;
                      
                      console.log('Applied texture as lightMap for Phong/Lambert material');
                      
                    } else {
                      // 对于基础材质，使用透明度混合
                      newMaterial.map = texture;
                      newMaterial.transparent = true;
                      newMaterial.opacity = 0.7; // 让原始纹理透出
                      
                      console.log('Applied texture with transparency blending for basic material');
                    }
                    
                  } else {
                    // 如果没有原始纹理，直接应用新纹理
                    console.log('No original texture, applying new texture directly');
                    newMaterial.map = texture;
                  }
                  
                  newMaterial.transparent = appliedTexture.opacity < 1;
                  if (appliedTexture.opacity < 1) {
                    newMaterial.opacity = appliedTexture.opacity;
                  }
                  newMaterial.needsUpdate = true;
                  
                  // 确保材质可见
                  newMaterial.visible = true;
                  
                } else {
                  // 对于其他材质类型，创建一个保留原有特性的标准材质
                  console.log('Creating blended MeshStandardMaterial for unknown material type:', material.constructor.name);
                  
                  const originalMap = material.map;
                  const standardMaterial = new THREE.MeshStandardMaterial({
                    map: originalMap || texture, // 优先使用原始贴图
                    emissiveMap: originalMap ? texture : null, // 如果有原始贴图，新贴图作为发光贴图
                    emissive: originalMap ? new THREE.Color(0.1, 0.1, 0.1) : new THREE.Color(0, 0, 0),
                    transparent: appliedTexture.opacity < 1,
                    opacity: appliedTexture.opacity,
                    side: THREE.DoubleSide,
                    // 保持原材质的一些属性
                    color: material.color ? material.color.clone() : new THREE.Color(1, 1, 1)
                  });
                  
                  child.material = standardMaterial;
                  console.log(`艹！贴图 ${textureFile.originalName} 已成功混合到网格（新标准材质）！`);
                  return;
                }
                
                child.material = newMaterial;
                console.log(`艹！贴图 ${textureFile.originalName} 已成功应用到网格 ${child.name}！`);
              },
              undefined,
              (error) => {
                console.error('艹！贴图加载失败:', error);
              }
            );
          }
        }
      }
    });
  }, [scene, appliedTextures, uploadedTextures]);

  // 应用六视图贴图到模型 - 改进实时渲染
  useEffect(() => {
    if (!scene) return;

    // 检查是否有六视图贴图需要应用
    const hasViewTextures = Object.values(viewTextures).some(textures => textures.length > 0);

    console.log('六视图贴图状态更新:', { hasViewTextures, viewTextures, viewMasks });

    // 遍历所有视图并应用贴图
    const views = ['front', 'back', 'left', 'right', 'top', 'bottom'] as const;

    // 先清除之前的贴图
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material) {
        const material = child.material as THREE.MeshStandardMaterial;
        // 恢复原始材质
        if (material.userData.originalMap) {
          material.map = material.userData.originalMap;
          material.needsUpdate = true;
        }
      }
    });

    if (!hasViewTextures) return;

    views.forEach(view => {
      const textures = viewTextures[view];
      const masks = viewMasks[view];

      if (textures && textures.length > 0) {
        console.log(`应用 ${view} 视图贴图:`, textures);

        // 为每个视图创建投影贴图
        textures.forEach(texture => {
          if (texture.imageUrl) {
            const loader = new THREE.TextureLoader();
            loader.load(texture.imageUrl, (tex) => {
              tex.encoding = THREE.sRGBEncoding;
              tex.wrapS = THREE.RepeatWrapping;
              tex.wrapT = THREE.RepeatWrapping;

              // 根据视图方向创建投影
              applyProjectedTexture(scene, tex, view, texture, masks);
            });
          }
        });
      }
    });
  }, [scene, viewTextures, viewMasks]);

  // 投影贴图应用函数 - 改进版本
  const applyProjectedTexture = (
    scene: THREE.Object3D,
    texture: THREE.Texture,
    view: string,
    textureData: any,
    masks: any[]
  ) => {
    console.log(`正在应用${view}视图贴图...`, textureData);

    scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        const material = child.material as THREE.MeshStandardMaterial;

        // 保存原始贴图
        if (!material.userData.originalMap) {
          material.userData.originalMap = material.map;
        }

        // 根据视图方向判断是否应用贴图
        const shouldApplyToMesh = checkMeshFacingDirection(child, view);

        if (shouldApplyToMesh) {
          // 创建混合贴图
          if (textureData.maskId && masks) {
            const mask = masks.find(m => m.id === textureData.maskId);
            if (mask && mask.bounds) {
              // 应用贴图变换
              texture.offset.set(
                textureData.x - 0.5,
                textureData.y - 0.5
              );
              texture.repeat.set(
                textureData.scale,
                textureData.scale
              );
              texture.rotation = textureData.rotation * Math.PI / 180;
              texture.center.set(0.5, 0.5);
            }
          }

          // 直接替换主贴图以实现即时预览
          material.map = texture;
          material.needsUpdate = true;

          console.log(`成功应用贴图到网格: ${child.name}`);
        }
      }
    });
  };

  // 检查网格面向方向
  const checkMeshFacingDirection = (mesh: THREE.Mesh, view: string): boolean => {
    // 简化的方向检查 - 可以根据需要细化
    const geometry = mesh.geometry;
    if (!geometry.attributes.normal) return false;

    // 对于测试，暂时返回true以确保贴图能应用
    return true;
  };

  // 获取投影矩阵
  const getProjectionMatrix = (view: string): THREE.Matrix4 => {
    const matrix = new THREE.Matrix4();
    const distance = 5;

    switch(view) {
      case 'front':
        matrix.lookAt(
          new THREE.Vector3(0, 0, distance),
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 1, 0)
        );
        break;
      case 'back':
        matrix.lookAt(
          new THREE.Vector3(0, 0, -distance),
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 1, 0)
        );
        break;
      case 'left':
        matrix.lookAt(
          new THREE.Vector3(-distance, 0, 0),
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 1, 0)
        );
        break;
      case 'right':
        matrix.lookAt(
          new THREE.Vector3(distance, 0, 0),
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 1, 0)
        );
        break;
      case 'top':
        matrix.lookAt(
          new THREE.Vector3(0, distance, 0),
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, 1)
        );
        break;
      case 'bottom':
        matrix.lookAt(
          new THREE.Vector3(0, -distance, 0),
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0, 0, -1)
        );
        break;
    }

    return matrix.invert();
  };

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
  const { appliedTextures, uploadedTextures } = useSelector((state: RootState) => state.texture);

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
          backdropFilter: 'blur(4px)',
          minWidth: '200px'
        }}>
          <div>📁 {modelName}</div>
          {appliedTextures.length > 0 && (
            <div style={{ 
              fontSize: '12px', 
              color: '#52c41a', 
              marginTop: '4px',
              borderTop: '1px solid rgba(255,255,255,0.2)',
              paddingTop: '4px'
            }}>
              🎨 已应用贴图: {appliedTextures.length} 个
              {appliedTextures.map((applied, index) => {
                const texture = uploadedTextures.find(t => t.id === applied.textureId);
                return (
                  <div key={applied.id} style={{ fontSize: '10px', color: '#cccccc', marginLeft: '12px' }}>
                    • {texture?.originalName || '未知贴图'}
                  </div>
                );
              })}
            </div>
          )}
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