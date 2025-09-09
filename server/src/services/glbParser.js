import fs from 'fs-extra';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';

/**
 * GLB文件解析服务
 * 老王我写的真正GLB解析器，使用gltf-transform库
 */

/**
 * 解析GLB文件
 * @param {string} filePath - GLB文件路径
 * @returns {Object} 解析后的模型数据
 */
export const parseGLBFile = async (filePath) => {
  try {
    console.log(`开始解析GLB文件: ${filePath}`);

    // 检查文件是否存在
    if (!await fs.pathExists(filePath)) {
      throw new Error(`文件不存在: ${filePath}`);
    }

    // 创建glTF IO实例
    const io = new NodeIO()
      .registerExtensions(ALL_EXTENSIONS);

    // 读取并解析GLB文件
    const document = await io.read(filePath);
    const root = document.getRoot();
    
    // 获取文件统计信息
    const fileStats = await fs.stat(filePath);
    console.log(`GLB文件大小: ${(fileStats.size / (1024 * 1024)).toFixed(2)} MB`);

    // 解析场景节点结构
    const scenes = root.listScenes();
    const nodes = root.listNodes();
    const meshes = root.listMeshes();
    const materials = root.listMaterials();
    const textures = root.listTextures();
    const animations = root.listAnimations();
    const accessors = root.listAccessors();

    // 构建节点树结构
    const parsedNodes = [];
    const nodeIdMap = new Map();
    
    nodes.forEach((node, index) => {
      const nodeId = `node_${index}`;
      nodeIdMap.set(node, nodeId);
      
      const parsedNode = {
        id: nodeId,
        name: node.getName() || `节点_${index}`,
        parentId: null, // 稍后填充
        depth: 0, // 稍后计算
        type: node.getMesh() ? 'mesh' : 'node',
        visible: true,
        transform: {
          translation: node.getTranslation() || [0, 0, 0],
          rotation: node.getRotation() || [0, 0, 0, 1],
          scale: node.getScale() || [1, 1, 1]
        },
        mesh: node.getMesh() ? `mesh_${meshes.indexOf(node.getMesh())}` : null,
        children: []
      };
      
      parsedNodes.push(parsedNode);
    });

    // 建立父子关系
    nodes.forEach((node, index) => {
      const nodeId = `node_${index}`;
      const children = node.listChildren();
      
      children.forEach(child => {
        const childId = nodeIdMap.get(child);
        const childNode = parsedNodes.find(n => n.id === childId);
        const parentNode = parsedNodes.find(n => n.id === nodeId);
        
        if (childNode && parentNode) {
          childNode.parentId = nodeId;
          parentNode.children.push(childId);
        }
      });
    });

    // 计算节点深度
    const calculateDepth = (nodeId, depth = 0) => {
      const node = parsedNodes.find(n => n.id === nodeId);
      if (node) {
        node.depth = depth;
        node.children.forEach(childId => {
          calculateDepth(childId, depth + 1);
        });
      }
    };

    // 为根节点计算深度
    parsedNodes.forEach(node => {
      if (node.parentId === null) {
        calculateDepth(node.id, 0);
      }
    });

    // 解析网格数据
    const parsedMeshes = meshes.map((mesh, index) => {
      const primitives = mesh.listPrimitives().map((primitive, primIndex) => {
        const material = primitive.getMaterial();
        const indices = primitive.getIndices();
        const position = primitive.getAttribute('POSITION');
        const normal = primitive.getAttribute('NORMAL');
        const texcoord = primitive.getAttribute('TEXCOORD_0');
        
        // 提取实际的UV坐标数据
        let uvCoordinates = null;
        if (texcoord) {
          const uvArray = texcoord.getArray();
          uvCoordinates = [];
          for (let i = 0; i < uvArray.length; i += 2) {
            uvCoordinates.push({
              u: uvArray[i],
              v: uvArray[i + 1]
            });
          }
          console.log(`网格 ${index} 图元 ${primIndex}: 提取了 ${uvCoordinates.length} 个UV坐标`);
        }
        
        // 提取顶点位置数据
        let positions = null;
        if (position) {
          const posArray = position.getArray();
          positions = [];
          for (let i = 0; i < posArray.length; i += 3) {
            positions.push({
              x: posArray[i],
              y: posArray[i + 1],
              z: posArray[i + 2]
            });
          }
        }
        
        // 提取索引数据
        let indexArray = null;
        if (indices) {
          indexArray = Array.from(indices.getArray());
        }
        
        return {
          id: `primitive_${primIndex}`,
          mode: primitive.getMode() || 4, // TRIANGLES
          material: material ? `material_${materials.indexOf(material)}` : null,
          attributes: ['POSITION', 'NORMAL', 'TEXCOORD_0'].filter(attr => primitive.getAttribute(attr)),
          vertexCount: position ? position.getCount() : 0,
          indexCount: indices ? indices.getCount() : 0,
          // 新增：实际的几何数据
          uvCoordinates: uvCoordinates, // UV坐标数组
          positions: positions, // 顶点位置数组
          indices: indexArray // 索引数组
        };
      });

      return {
        id: `mesh_${index}`,
        name: mesh.getName() || `网格_${index}`,
        primitiveCount: primitives.length,
        primitives
      };
    });

    // 解析材质数据
    const parsedMaterials = materials.map((material, index) => {
      const baseColorTexture = material.getBaseColorTexture();
      const normalTexture = material.getNormalTexture();
      const metallicRoughnessTexture = material.getMetallicRoughnessTexture();

      return {
        id: `material_${index}`,
        name: material.getName() || `材质_${index}`,
        type: 'PBR',
        properties: {
          baseColorFactor: material.getBaseColorFactor() || [1, 1, 1, 1],
          metallicFactor: material.getMetallicFactor() ?? 1,
          roughnessFactor: material.getRoughnessFactor() ?? 1,
          alphaCutoff: material.getAlphaCutoff() ?? 0.5,
          alphaMode: material.getAlphaMode() || 'OPAQUE',
          doubleSided: material.getDoubleSided() ?? false
        },
        textures: {
          baseColor: baseColorTexture ? `texture_${textures.indexOf(baseColorTexture)}` : null,
          normal: normalTexture ? `texture_${textures.indexOf(normalTexture)}` : null,
          metallicRoughness: metallicRoughnessTexture ? `texture_${textures.indexOf(metallicRoughnessTexture)}` : null
        }
      };
    });

    // 解析贴图数据
    const parsedTextures = textures.map((texture, index) => {
      const image = texture.getImage();
      return {
        id: `texture_${index}`,
        name: texture.getName() || `贴图_${index}`,
        mimeType: texture.getMimeType() || 'image/png',
        size: image ? image.byteLength : 0,
        uri: texture.getURI() || null
      };
    });

    // 解析动画数据
    const parsedAnimations = animations.map((animation, index) => ({
      id: `animation_${index}`,
      name: animation.getName() || `动画_${index}`,
      duration: 0, // 需要计算实际时长
      channels: animation.listChannels().length,
      samplers: animation.listSamplers().length
    }));

    // 计算统计信息
    let totalTriangles = 0;
    let totalVertices = 0;
    let boundingBoxMin = [Infinity, Infinity, Infinity];
    let boundingBoxMax = [-Infinity, -Infinity, -Infinity];

    meshes.forEach(mesh => {
      mesh.listPrimitives().forEach(primitive => {
        const indices = primitive.getIndices();
        const position = primitive.getAttribute('POSITION');
        
        if (indices) {
          totalTriangles += Math.floor(indices.getCount() / 3);
        }
        
        if (position) {
          totalVertices += position.getCount();
          
          // 计算包围盒（简化版本）
          const positionArray = position.getArray();
          for (let i = 0; i < positionArray.length; i += 3) {
            const x = positionArray[i];
            const y = positionArray[i + 1];
            const z = positionArray[i + 2];
            
            boundingBoxMin[0] = Math.min(boundingBoxMin[0], x);
            boundingBoxMin[1] = Math.min(boundingBoxMin[1], y);
            boundingBoxMin[2] = Math.min(boundingBoxMin[2], z);
            
            boundingBoxMax[0] = Math.max(boundingBoxMax[0], x);
            boundingBoxMax[1] = Math.max(boundingBoxMax[1], y);
            boundingBoxMax[2] = Math.max(boundingBoxMax[2], z);
          }
        }
      });
    });

    // 如果没有顶点数据，设置默认包围盒
    if (totalVertices === 0) {
      boundingBoxMin = [-1, -1, -1];
      boundingBoxMax = [1, 1, 1];
    }

    const result = {
      nodes: parsedNodes,
      meshes: parsedMeshes,
      materials: parsedMaterials,
      textures: parsedTextures,
      animations: parsedAnimations,
      triangleCount: totalTriangles,
      vertexCount: totalVertices,
      boundingBox: {
        min: boundingBoxMin,
        max: boundingBoxMax
      }
    };

    console.log(`GLB文件解析成功！节点: ${parsedNodes.length}, 网格: ${parsedMeshes.length}, 材质: ${parsedMaterials.length}, 贴图: ${parsedTextures.length}, 三角面: ${totalTriangles}, 顶点: ${totalVertices}`);
    return result;

  } catch (error) {
    console.error('艹！GLB文件解析失败:', error);
    const customError = new Error(`GLB文件解析失败: ${error.message}`);
    customError.code = 'GLB_PARSE_ERROR';
    throw customError;
  }
};