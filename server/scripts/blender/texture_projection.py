#!/usr/bin/env python3
"""
纹理投影脚本
使用Blender相机投影将六视图纹理映射回3D模型
"""

import bpy
import bmesh
import mathutils
import json
import os
import sys
import argparse
from mathutils import Vector, Matrix

class TextureProjector:
    def __init__(self, model_path, projections_file, output_path):
        self.model_path = model_path
        self.projections_file = projections_file
        self.output_path = output_path

        self.model_object = None
        self.projection_data = None

    def load_projection_data(self):
        """加载投影数据"""
        try:
            with open(self.projections_file, 'r', encoding='utf-8') as f:
                self.projection_data = json.load(f)
            print(f"Loaded projection data: {len(self.projection_data)} views")
            return True
        except Exception as e:
            print(f"Error loading projection data: {str(e)}")
            return False

    def setup_scene(self):
        """设置Blender场景"""
        print("Setting up scene for projection...")

        # 清除默认场景
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)

        # 设置渲染引擎
        scene = bpy.context.scene
        scene.render.engine = 'CYCLES'

    def load_model(self):
        """加载3D模型"""
        print(f"Loading model from: {self.model_path}")

        file_extension = os.path.splitext(self.model_path)[1].lower()

        try:
            if file_extension == '.glb' or file_extension == '.gltf':
                bpy.ops.import_scene.gltf(filepath=self.model_path)
            elif file_extension == '.obj':
                bpy.ops.import_scene.obj(filepath=self.model_path)
            elif file_extension == '.fbx':
                bpy.ops.import_scene.fbx(filepath=self.model_path)
            else:
                raise ValueError(f"Unsupported file format: {file_extension}")

        except Exception as e:
            print(f"Error loading model: {str(e)}")
            return False

        # 获取导入的网格对象
        mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
        if not mesh_objects:
            print("No mesh objects found")
            return False

        self.model_object = mesh_objects[0]
        print(f"Model loaded: {self.model_object.name}")

        return True

    def create_projection_material(self, view_name, texture_path, view_metadata):
        """为特定视图创建投影材质"""
        material_name = f"ProjectionMaterial_{view_name}"

        # 创建新材质
        material = bpy.data.materials.new(name=material_name)
        material.use_nodes = True
        nodes = material.node_tree.nodes
        links = material.node_tree.links

        # 清除默认节点
        nodes.clear()

        # 创建节点
        # 1. 纹理坐标节点
        tex_coord = nodes.new(type='ShaderNodeTexCoord')

        # 2. 映射节点 - 用于相机投影
        mapping = nodes.new(type='ShaderNodeMapping')

        # 3. 图像纹理节点
        image_texture = nodes.new(type='ShaderNodeTexImage')

        # 加载纹理图像
        try:
            if os.path.exists(texture_path):
                image = bpy.data.images.load(texture_path)
                image_texture.image = image
                image_texture.projection = 'FLAT'  # 平面投影
            else:
                print(f"Warning: Texture file not found: {texture_path}")
        except Exception as e:
            print(f"Error loading texture {texture_path}: {str(e)}")

        # 4. BSDF节点
        bsdf = nodes.new(type='ShaderNodeBsdfPrincipled')

        # 5. 输出节点
        output = nodes.new(type='ShaderNodeOutputMaterial')

        # 连接节点
        links.new(tex_coord.outputs['Camera'], mapping.inputs['Vector'])
        links.new(mapping.outputs['Vector'], image_texture.inputs['Vector'])
        links.new(image_texture.outputs['Color'], bsdf.inputs['Base Color'])
        links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

        # 配置映射节点以实现正确的投影
        camera_metadata = view_metadata.get('camera', {})
        if camera_metadata:
            # 根据相机参数调整映射
            mapping.inputs['Scale'].default_value = (1, 1, 1)
            mapping.inputs['Rotation'].default_value = (0, 0, 0)
            mapping.inputs['Location'].default_value = (0, 0, 0)

        # 设置材质混合模式
        material.blend_method = 'BLEND'
        material.use_backface_culling = False

        return material

    def setup_camera_projection(self, view_name, view_data):
        """设置相机投影"""
        composite_images = view_data.get('compositeImages', {})
        view_metadata = view_data.get('viewMetadata', {})

        if view_name not in composite_images:
            print(f"No composite image for view: {view_name}")
            return None

        composite_info = composite_images[view_name]
        if not composite_info.get('success'):
            print(f"Composite failed for view: {view_name}")
            return None

        texture_path = composite_info['imagePath']
        metadata = view_metadata.get(view_name, {})

        # 创建投影相机
        bpy.ops.object.camera_add()
        camera = bpy.context.active_object
        camera.name = f"ProjectionCamera_{view_name}"

        # 设置相机位置和朝向（从元数据恢复）
        if 'camera_location' in metadata:
            camera.location = Vector(metadata['camera_location'])

        if 'camera_rotation' in metadata:
            camera.rotation_euler = mathutils.Euler(metadata['camera_rotation'])

        if 'ortho_scale' in metadata:
            camera.data.type = 'ORTHO'
            camera.data.ortho_scale = metadata['ortho_scale']

        # 创建投影材质
        projection_material = self.create_projection_material(view_name, texture_path, metadata)

        return {
            'camera': camera,
            'material': projection_material,
            'metadata': metadata
        }

    def apply_camera_projections(self):
        """应用所有相机投影"""
        print("Applying camera projections...")

        if not self.model_object:
            print("No model object available")
            return False

        # 创建材质列表
        projection_materials = []

        for view_name in ['front', 'back', 'left', 'right', 'top', 'bottom']:
            projection_setup = self.setup_camera_projection(view_name, self.projection_data)
            if projection_setup:
                projection_materials.append(projection_setup['material'])

        if not projection_materials:
            print("No valid projections created")
            return False

        # 为模型对象创建混合材质
        final_material = self.create_blended_material(projection_materials)

        # 清除现有材质
        self.model_object.data.materials.clear()

        # 应用新材质
        self.model_object.data.materials.append(final_material)

        print(f"Applied {len(projection_materials)} projection materials")
        return True

    def create_blended_material(self, projection_materials):
        """创建混合多个投影的材质"""
        blended_material = bpy.data.materials.new(name="BlendedProjectionMaterial")
        blended_material.use_nodes = True
        nodes = blended_material.node_tree.nodes
        links = blended_material.node_tree.links

        # 清除默认节点
        nodes.clear()

        # 创建混合节点网络
        mix_nodes = []
        current_mix_input = None

        # 为每个投影材质创建混合节点
        for i, proj_material in enumerate(projection_materials):
            if i == 0:
                # 第一个材质直接连接
                current_mix_input = self.copy_material_nodes(proj_material, nodes, links)
            else:
                # 创建混合节点
                mix_node = nodes.new(type='ShaderNodeMixRGB')
                mix_node.blend_type = 'MIX'
                mix_node.inputs['Fac'].default_value = 0.5  # 50%混合

                # 连接当前输入到Color1
                if current_mix_input:
                    links.new(current_mix_input, mix_node.inputs['Color1'])

                # 连接新材质到Color2
                proj_input = self.copy_material_nodes(proj_material, nodes, links)
                if proj_input:
                    links.new(proj_input, mix_node.inputs['Color2'])

                current_mix_input = mix_node.outputs['Color']
                mix_nodes.append(mix_node)

        # 连接到最终BSDF
        bsdf = nodes.new(type='ShaderNodeBsdfPrincipled')
        output = nodes.new(type='ShaderNodeOutputMaterial')

        if current_mix_input:
            links.new(current_mix_input, bsdf.inputs['Base Color'])

        links.new(bsdf.outputs['BSDF'], output.inputs['Surface'])

        return blended_material

    def copy_material_nodes(self, source_material, target_nodes, target_links):
        """复制材质节点到目标材质中"""
        # 这是一个简化的实现，实际项目中可能需要更复杂的节点复制逻辑
        if not source_material.use_nodes:
            return None

        # 查找源材质的图像纹理节点
        source_nodes = source_material.node_tree.nodes
        image_texture = None

        for node in source_nodes:
            if node.type == 'TEX_IMAGE' and node.image:
                image_texture = node
                break

        if not image_texture:
            return None

        # 在目标材质中创建对应的纹理节点
        new_image_node = target_nodes.new(type='ShaderNodeTexImage')
        new_image_node.image = image_texture.image
        new_image_node.projection = image_texture.projection

        return new_image_node.outputs['Color']

    def export_model(self):
        """导出处理后的模型"""
        print(f"Exporting model to: {self.output_path}")

        try:
            # 选择模型对象
            bpy.ops.object.select_all(action='DESELECT')
            self.model_object.select_set(True)
            bpy.context.view_layer.objects.active = self.model_object

            # 导出为GLB
            output_dir = os.path.dirname(self.output_path)
            os.makedirs(output_dir, exist_ok=True)

            if self.output_path.lower().endswith('.glb'):
                bpy.ops.export_scene.gltf(
                    filepath=self.output_path,
                    use_selection=True,
                    export_format='GLB',
                    export_materials='EXPORT'
                )
            elif self.output_path.lower().endswith('.obj'):
                bpy.ops.export_scene.obj(
                    filepath=self.output_path,
                    use_selection=True,
                    use_materials=True
                )
            else:
                # 默认导出为GLB
                glb_path = os.path.splitext(self.output_path)[0] + '.glb'
                bpy.ops.export_scene.gltf(
                    filepath=glb_path,
                    use_selection=True,
                    export_format='GLB',
                    export_materials='EXPORT'
                )
                self.output_path = glb_path

            print("Model exported successfully")
            return True

        except Exception as e:
            print(f"Error exporting model: {str(e)}")
            return False

    def run(self):
        """执行完整的投影流程"""
        try:
            if not self.load_projection_data():
                return False

            self.setup_scene()

            if not self.load_model():
                return False

            if not self.apply_camera_projections():
                return False

            if not self.export_model():
                return False

            print("Texture projection completed successfully!")
            return True

        except Exception as e:
            print(f"Error in projection process: {str(e)}")
            import traceback
            traceback.print_exc()
            return False

def main():
    """主函数"""
    try:
        argv = sys.argv[sys.argv.index("--") + 1:]
    except ValueError:
        argv = []

    parser = argparse.ArgumentParser(description='Blender Texture Projection')
    parser.add_argument('--model', required=True, help='Input 3D model file')
    parser.add_argument('--projections', required=True, help='Projections data file')
    parser.add_argument('--output', required=True, help='Output model file')

    args = parser.parse_args(argv)

    print(f"Arguments: {args}")

    projector = TextureProjector(
        model_path=args.model,
        projections_file=args.projections,
        output_path=args.output
    )

    success = projector.run()
    sys.exit(0 if success else 1)

if __name__ == "__main__":
    main()