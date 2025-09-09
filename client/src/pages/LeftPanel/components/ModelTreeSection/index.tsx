import React from 'react';
import { Card, Tree, Input, Empty } from 'antd';
import { SearchOutlined, EyeOutlined, EyeInvisibleOutlined } from '@ant-design/icons';
import { useSelector, useDispatch } from 'react-redux';
import { RootState } from '@store';
import { selectNode, toggleNodeVisibility } from '@store/slices/modelSlice';

const { Search } = Input;

/**
 * 模型层级树视图
 * 老王我写的模型结构展示组件
 */
const ModelTreeSection: React.FC = () => {
  const dispatch = useDispatch();
  const { nodes, selectedNodeId } = useSelector((state: RootState) => state.model);

  // 构建树形数据
  const buildTreeData = () => {
    if (!nodes.length) return [];

    const nodeMap = new Map();
    nodes.forEach(node => {
      nodeMap.set(node.id, {
        key: node.id,
        title: (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span>{node.name}</span>
            <span 
              onClick={(e) => {
                e.stopPropagation();
                dispatch(toggleNodeVisibility(node.id));
              }}
              style={{ cursor: 'pointer', color: node.visible ? '#1890ff' : '#666666' }}
            >
              {node.visible ? <EyeOutlined /> : <EyeInvisibleOutlined />}
            </span>
          </div>
        ),
        children: []
      });
    });

    // 构建父子关系
    const rootNodes: any[] = [];
    nodes.forEach(node => {
      const treeNode = nodeMap.get(node.id);
      if (node.parentId && nodeMap.has(node.parentId)) {
        const parent = nodeMap.get(node.parentId);
        parent.children.push(treeNode);
      } else {
        rootNodes.push(treeNode);
      }
    });

    return rootNodes;
  };

  const handleSelect = (selectedKeys: React.Key[]) => {
    const nodeId = selectedKeys[0] as string;
    dispatch(selectNode(nodeId || null));
  };

  const treeData = buildTreeData();

  return (
    <Card 
      title="📋 模型结构" 
      size="small"
      style={{ background: '#404040', borderColor: '#555555' }}
      headStyle={{ color: '#ffffff', borderBottom: '1px solid #555555' }}
      bodyStyle={{ padding: '12px' }}
    >
      {treeData.length > 0 ? (
        <>
          <Search
            placeholder="搜索组件..."
            allowClear
            prefix={<SearchOutlined />}
            style={{ marginBottom: '12px' }}
            size="small"
          />
          <Tree
            treeData={treeData}
            selectedKeys={selectedNodeId ? [selectedNodeId] : []}
            onSelect={handleSelect}
            defaultExpandAll
            showLine
            style={{ 
              background: 'transparent',
              color: '#ffffff'
            }}
          />
        </>
      ) : (
        <Empty 
          description="暂无模型数据"
          style={{ color: '#cccccc' }}
          image={Empty.PRESENTED_IMAGE_SIMPLE}
        />
      )}
    </Card>
  );
};

export default ModelTreeSection;