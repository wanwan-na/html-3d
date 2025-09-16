#!/usr/bin/env python3
"""
Blender六视图渲染脚本
用于生成3D模型的六个标准视角（前后左右顶底）的高质量渲染图
"""

import bpy
import bmesh
import mathutils
import json
import os
import sys
import argparse
from mathutils import Vector, Matrix

class SixViewRenderer:
    def __init__(self, model_path, output_dir, **kwargs):
        self.model_path = model_path
        self.output_dir = output_dir

        # 渲染参数
        self.resolution = kwargs.get('resolution', 1024)
        self.samples = kwargs.get('samples', 64)
        self.output_format = kwargs.get('format', 'png').upper()
        self.transparent = kwargs.get('transparent', True)
        self.lighting = kwargs.get('lighting', 'studio')

        # 视图定义
        self.views = {
            'front': {
                'rotation': (90, 0, 0),  # X, Y, Z轴旋转角度（度）
                'position_offset': (0, 0, 3),
                'name': '前视图'
            },
            'back': {
                'rotation': (90, 0, 180),
                'position_offset': (0, 0, -3),
                'name': '后视图'
            },
            'left': {
                'rotation': (90, 0, 90),
                'position_offset': (-3, 0, 0),
                'name': '左视图'
            },
            'right': {
                'rotation': (90, 0, -90),
                'position_offset': (3, 0, 0),
                'name': '右视图'
            },
            'top': {
                'rotation': (0, 0, 0),
                'position_offset': (0, 3, 0),
                'name': '顶视图'
            },
            'bottom': {
                'rotation': (180, 0, 0),
                'position_offset': (0, -3, 0),
                'name': '底视图'
            }
        }

        self.model_object = None
        self.original_camera = None
        self.model_bounds = None

    def setup_scene(self):
        """设置Blender场景"""
        print("Setting up Blender scene...")

        # 清除默认场景
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.object.delete(use_global=False)

        # 设置渲染引擎和参数
        scene = bpy.context.scene
        scene.render.engine = 'CYCLES'
        scene.render.resolution_x = self.resolution
        scene.render.resolution_y = self.resolution
        scene.render.resolution_percentage = 100

        # Cycles设置
        scene.cycles.samples = self.samples
        scene.cycles.use_denoising = True

        # 如果需要透明背景
        if self.transparent:
            scene.render.film_transparent = True
            scene.render.image_settings.color_mode = 'RGBA'
        else:
            scene.render.film_transparent = False
            scene.render.image_settings.color_mode = 'RGB'

        # 设置输出格式
        scene.render.image_settings.file_format = self.output_format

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
            elif file_extension == '.blend':
                bpy.ops.wm.open_mainfile(filepath=self.model_path)
            else:
                raise ValueError(f"Unsupported file format: {file_extension}")

        except Exception as e:
            print(f"Error loading model: {str(e)}")
            return False

        # 获取导入的对象
        if bpy.context.selected_objects:
            self.model_object = bpy.context.selected_objects[0]
        else:
            # 尝试获取场景中的网格对象
            mesh_objects = [obj for obj in bpy.context.scene.objects if obj.type == 'MESH']
            if mesh_objects:
                self.model_object = mesh_objects[0]
            else:
                print("No mesh objects found in the scene")
                return False

        print(f"Model loaded: {self.model_object.name}")
        self.analyze_model()
        return True

    def analyze_model(self):
        """分析模型属性"""
        if not self.model_object:
            return

        # 确保对象处于编辑模式以获取准确数据
        bpy.context.view_layer.objects.active = self.model_object

        # 计算边界框
        bbox_corners = [self.model_object.matrix_world @ Vector(corner) for corner in self.model_object.bound_box]

        self.model_bounds = {
            'min': Vector((
                min(corner.x for corner in bbox_corners),
                min(corner.y for corner in bbox_corners),
                min(corner.z for corner in bbox_corners)
            )),
            'max': Vector((
                max(corner.x for corner in bbox_corners),
                max(corner.y for corner in bbox_corners),
                max(corner.z for corner in bbox_corners)
            ))
        }

        # 计算中心点和尺寸
        self.model_bounds['center'] = (self.model_bounds['min'] + self.model_bounds['max']) / 2
        self.model_bounds['size'] = self.model_bounds['max'] - self.model_bounds['min']
        self.model_bounds['max_dimension'] = max(self.model_bounds['size'])

        # 获取网格统计信息
        mesh = self.model_object.data
        self.model_stats = {
            'vertices': len(mesh.vertices),
            'edges': len(mesh.edges),
            'faces': len(mesh.polygons),
            'materials': len(mesh.materials)
        }

        print(f"Model bounds: {self.model_bounds}")
        print(f"Model stats: {self.model_stats}")

    def setup_lighting(self):
        """设置照明"""
        print(f"Setting up {self.lighting} lighting...")

        if self.lighting == 'studio':
            self.setup_studio_lighting()
        elif self.lighting == 'natural':
            self.setup_natural_lighting()
        elif self.lighting == 'minimal':
            self.setup_minimal_lighting()
        else:
            self.setup_studio_lighting()  # 默认工作室照明

    def setup_studio_lighting(self):
        """工作室照明设置"""
        # 主光源
        bpy.ops.object.light_add(type='AREA', location=(4, 4, 8))
        key_light = bpy.context.active_object
        key_light.data.energy = 100
        key_light.data.size = 5

        # 补光
        bpy.ops.object.light_add(type='AREA', location=(-4, -2, 6))
        fill_light = bpy.context.active_object
        fill_light.data.energy = 50
        fill_light.data.size = 3

        # 背景光
        bpy.ops.object.light_add(type='AREA', location=(0, -8, 4))
        back_light = bpy.context.active_object
        back_light.data.energy = 30
        back_light.data.size = 4

    def setup_natural_lighting(self):
        """自然光照明设置"""
        # 太阳光
        bpy.ops.object.light_add(type='SUN', location=(10, 10, 10))
        sun_light = bpy.context.active_object
        sun_light.data.energy = 5
        sun_light.rotation_euler = (0.785, 0, 0.785)  # 45度角

        # 天空环境
        world = bpy.context.scene.world
        if world:
            world.use_nodes = True
            bg_node = world.node_tree.nodes.get('Background')
            if bg_node:
                bg_node.inputs[1].default_value = 1.0  # 强度

    def setup_minimal_lighting(self):
        """最小照明设置"""
        # 单一环境光
        bpy.ops.object.light_add(type='SUN', location=(5, 5, 10))
        light = bpy.context.active_object
        light.data.energy = 3

    def create_camera_for_view(self, view_name, view_config):
        """为特定视角创建相机"""
        # 创建相机
        bpy.ops.object.camera_add()
        camera = bpy.context.active_object
        camera.name = f"Camera_{view_name}"

        if not self.model_bounds:
            print("Warning: Model bounds not available, using default camera position")
            return camera

        # 计算相机位置
        center = self.model_bounds['center']
        max_dim = self.model_bounds['max_dimension']

        # 距离调整以确保模型完全可见
        distance = max_dim * 2.5

        # 根据视图配置设置位置
        offset = Vector(view_config['position_offset']) * distance
        camera.location = center + offset

        # 设置相机朝向模型中心
        direction = center - camera.location
        camera.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()

        # 应用额外的旋转
        rotation_rad = [math.radians(angle) for angle in view_config['rotation']]
        additional_rotation = mathutils.Euler(rotation_rad, 'XYZ')
        camera.rotation_euler.rotate(additional_rotation)

        # 设置正交相机以获得平行投影
        camera.data.type = 'ORTHO'
        camera.data.ortho_scale = max_dim * 1.2  # 稍微放大以确保模型完全可见

        return camera

    def render_view(self, view_name, view_config):
        """渲染单个视角"""
        print(f"Rendering {view_config['name']} ({view_name})...")

        # 创建相机
        camera = self.create_camera_for_view(view_name, view_config)

        # 设置为活动相机
        bpy.context.scene.camera = camera

        # 设置输出路径
        output_path = os.path.join(self.output_dir, f"{view_name}")
        bpy.context.scene.render.filepath = output_path

        # 渲染
        bpy.ops.render.render(write_still=True)

        # 保存元数据
        metadata = {
            'view_name': view_name,
            'view_display_name': view_config['name'],
            'camera_location': list(camera.location),
            'camera_rotation': list(camera.rotation_euler),
            'ortho_scale': camera.data.ortho_scale,
            'resolution': [self.resolution, self.resolution],
            'model_bounds': {
                'min': list(self.model_bounds['min']),
                'max': list(self.model_bounds['max']),
                'center': list(self.model_bounds['center']),
                'size': list(self.model_bounds['size'])
            } if self.model_bounds else None,
            'model_stats': self.model_stats if hasattr(self, 'model_stats') else None
        }

        metadata_path = os.path.join(self.output_dir, f"{view_name}_metadata.json")
        with open(metadata_path, 'w', encoding='utf-8') as f:
            json.dump(metadata, f, indent=2, ensure_ascii=False)

        # 删除临时相机
        bpy.data.objects.remove(camera, do_unlink=True)

        print(f"View {view_name} rendered successfully")

    def render_all_views(self):
        """渲染所有六个视角"""
        print("Starting six-view rendering...")

        # 确保输出目录存在
        os.makedirs(self.output_dir, exist_ok=True)

        import time
        start_time = time.time()

        # 渲染每个视角
        for view_name, view_config in self.views.items():
            try:
                self.render_view(view_name, view_config)
            except Exception as e:
                print(f"Error rendering view {view_name}: {str(e)}")
                continue

        end_time = time.time()
        render_time = end_time - start_time

        print(f"Render time: {render_time:.2f} seconds")

        # 输出总体信息（用于Node.js解析）
        if self.model_bounds and hasattr(self, 'model_stats'):
            bounds = self.model_bounds
            stats = self.model_stats

            print(f"Bounding box: [{bounds['min'].x:.3f}, {bounds['min'].y:.3f}, {bounds['min'].z:.3f}, {bounds['max'].x:.3f}, {bounds['max'].y:.3f}, {bounds['max'].z:.3f}]")
            print(f"Vertices: {stats['vertices']}")
            print(f"Faces: {stats['faces']}")

    def run(self):
        """执行完整的渲染流程"""
        try:
            self.setup_scene()

            if not self.load_model():
                print("Failed to load model")
                return False

            self.setup_lighting()
            self.render_all_views()

            print("Six-view rendering completed successfully!")
            return True

        except Exception as e:
            print(f"Error in rendering process: {str(e)}")
            import traceback
            traceback.print_exc()
            return False

def main():
    """主函数 - 处理命令行参数"""
    # Blender会传递一些默认参数，我们需要找到 '--' 后的自定义参数
    try:
        argv = sys.argv[sys.argv.index("--") + 1:]
    except ValueError:
        argv = []

    parser = argparse.ArgumentParser(description='Blender Six-View Renderer')
    parser.add_argument('--model', required=True, help='3D model file path')
    parser.add_argument('--output', required=True, help='Output directory')
    parser.add_argument('--resolution', type=int, default=1024, help='Render resolution')
    parser.add_argument('--samples', type=int, default=64, help='Render samples')
    parser.add_argument('--format', default='png', choices=['png', 'jpg', 'tiff'], help='Output format')
    parser.add_argument('--transparent', type=str, default='true', choices=['true', 'false'], help='Transparent background')
    parser.add_argument('--lighting', default='studio', choices=['studio', 'natural', 'minimal'], help='Lighting setup')

    args = parser.parse_args(argv)

    # 转换字符串布尔值
    transparent = args.transparent.lower() == 'true'

    print(f"Arguments: {args}")

    # 创建渲染器并执行
    renderer = SixViewRenderer(
        model_path=args.model,
        output_dir=args.output,
        resolution=args.resolution,
        samples=args.samples,
        format=args.format,
        transparent=transparent,
        lighting=args.lighting
    )

    success = renderer.run()
    sys.exit(0 if success else 1)

if __name__ == "__main__":
    # 导入math模块
    import math
    main()