import { createSlice, PayloadAction } from '@reduxjs/toolkit';

/**
 * 模型数据接口
 */
interface ModelNode {
  id: string;
  name: string;
  parentId: string | null;
  depth: number;
  type: string;
  visible: boolean;
  transform: {
    translation: number[];
    rotation: number[];
    scale: number[];
  };
  mesh: string | null;
  children: string[];
}

interface ModelMesh {
  id: string;
  name: string;
  primitiveCount: number;
  primitives: any[];
}

interface ModelMaterial {
  id: string;
  name: string;
  type: string;
  properties: any;
  textures: any;
}

interface ModelTexture {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  uri: string | null;
}

interface ModelState {
  // 加载状态
  loading: boolean;
  error: string | null;
  
  // 模型基本信息
  modelId: string | null;
  modelName: string;
  
  // 模型数据
  nodes: ModelNode[];
  meshes: ModelMesh[];
  materials: ModelMaterial[];
  textures: ModelTexture[];
  
  // 统计信息
  triangleCount: number;
  vertexCount: number;
  boundingBox: {
    min: number[];
    max: number[];
  };
  
  // 当前选中的节点
  selectedNodeId: string | null;
  
  // 显示设置
  showWireframe: boolean;
  showBoundingBox: boolean;
}

/**
 * 初始状态
 */
const initialState: ModelState = {
  loading: false,
  error: null,
  modelId: null,
  modelName: '',
  nodes: [],
  meshes: [],
  materials: [],
  textures: [],
  triangleCount: 0,
  vertexCount: 0,
  boundingBox: {
    min: [-1, -1, -1],
    max: [1, 1, 1]
  },
  selectedNodeId: null,
  showWireframe: false,
  showBoundingBox: false
};

/**
 * 模型数据状态管理
 * 老王我写的模型状态切片
 */
const modelSlice = createSlice({
  name: 'model',
  initialState,
  reducers: {
    // 设置加载状态
    setLoading: (state, action: PayloadAction<boolean>) => {
      state.loading = action.payload;
      if (action.payload) {
        state.error = null;
      }
    },
    
    // 设置错误信息
    setError: (state, action: PayloadAction<string>) => {
      state.error = action.payload;
      state.loading = false;
    },
    
    // 设置模型数据
    setModelData: (state, action: PayloadAction<{
      modelId: string;
      modelName: string;
      nodes: ModelNode[];
      meshes: ModelMesh[];
      materials: ModelMaterial[];
      textures: ModelTexture[];
      triangleCount: number;
      vertexCount: number;
      boundingBox: { min: number[]; max: number[] };
    }>) => {
      const data = action.payload;
      state.modelId = data.modelId;
      state.modelName = data.modelName;
      state.nodes = data.nodes;
      state.meshes = data.meshes;
      state.materials = data.materials;
      state.textures = data.textures;
      state.triangleCount = data.triangleCount;
      state.vertexCount = data.vertexCount;
      state.boundingBox = data.boundingBox;
      state.loading = false;
      state.error = null;
    },
    
    // 选中节点
    selectNode: (state, action: PayloadAction<string | null>) => {
      state.selectedNodeId = action.payload;
    },
    
    // 切换节点可见性
    toggleNodeVisibility: (state, action: PayloadAction<string>) => {
      const nodeId = action.payload;
      const node = state.nodes.find(n => n.id === nodeId);
      if (node) {
        node.visible = !node.visible;
      }
    },
    
    // 切换线框显示
    toggleWireframe: (state) => {
      state.showWireframe = !state.showWireframe;
    },
    
    // 切换包围盒显示
    toggleBoundingBox: (state) => {
      state.showBoundingBox = !state.showBoundingBox;
    },
    
    // 清除模型数据
    clearModel: (state) => {
      Object.assign(state, initialState);
    }
  }
});

export const {
  setLoading,
  setError,
  setModelData,
  selectNode,
  toggleNodeVisibility,
  toggleWireframe,
  toggleBoundingBox,
  clearModel
} = modelSlice.actions;

export default modelSlice.reducer;