#!/usr/bin/env python3
"""
图像合成脚本
使用PIL和OpenCV进行蒙版和贴图的合成处理
"""

import json
import sys
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
import cv2

class TextureCompositor:
    def __init__(self, config_file):
        with open(config_file, 'r', encoding='utf-8') as f:
            self.config = json.load(f)

        self.output_dir = self.config['outputDir']
        self.view_images = self.config.get('viewImages', {})
        self.mask_images = self.config.get('maskImages', {})
        self.texture_images = self.config.get('textureImages', {})
        self.transforms = self.config.get('transforms', {})

        os.makedirs(self.output_dir, exist_ok=True)

    def load_image(self, image_path):
        """加载图像文件"""
        try:
            if os.path.exists(image_path):
                return Image.open(image_path).convert('RGBA')
            else:
                print(f"Warning: Image not found: {image_path}")
                return None
        except Exception as e:
            print(f"Error loading image {image_path}: {str(e)}")
            return None

    def create_mask_from_shape(self, shape_data, canvas_size):
        """从形状数据创建蒙版"""
        mask = Image.new('L', canvas_size, 0)
        draw = ImageDraw.Draw(mask)

        shape_type = shape_data.get('type', 'rectangle')
        points = shape_data.get('points', [])

        if shape_type == 'rectangle' and len(points) >= 2:
            # 矩形蒙版
            x1, y1 = points[0]['x'], points[0]['y']
            x2, y2 = points[1]['x'], points[1]['y']
            draw.rectangle([x1, y1, x2, y2], fill=255)

        elif shape_type == 'circle' and len(points) >= 2:
            # 圆形蒙版
            center = points[0]
            edge = points[1]
            radius = ((edge['x'] - center['x'])**2 + (edge['y'] - center['y'])**2)**0.5
            x1, y1 = center['x'] - radius, center['y'] - radius
            x2, y2 = center['x'] + radius, center['y'] + radius
            draw.ellipse([x1, y1, x2, y2], fill=255)

        elif shape_type == 'freehand' and len(points) > 2:
            # 自由绘制蒙版
            coords = [(p['x'], p['y']) for p in points]
            draw.polygon(coords, fill=255)

        return mask

    def apply_transform(self, image, transform):
        """应用变换（移动、缩放、旋转）"""
        if not transform:
            return image

        # 获取变换参数
        x_offset = transform.get('x', 0)
        y_offset = transform.get('y', 0)
        scale = transform.get('scale', 1.0)
        rotation = transform.get('rotation', 0)

        # 缩放
        if scale != 1.0:
            new_width = int(image.width * scale)
            new_height = int(image.height * scale)
            image = image.resize((new_width, new_height), Image.LANCZOS)

        # 旋转
        if rotation != 0:
            image = image.rotate(rotation, expand=True, fillcolor=(0, 0, 0, 0))

        # 移动 - 创建新画布并粘贴
        if x_offset != 0 or y_offset != 0:
            new_canvas = Image.new('RGBA',
                                   (image.width + abs(int(x_offset)) * 2,
                                    image.height + abs(int(y_offset)) * 2),
                                   (0, 0, 0, 0))
            paste_x = abs(int(x_offset)) + int(x_offset)
            paste_y = abs(int(y_offset)) + int(y_offset)
            new_canvas.paste(image, (paste_x, paste_y))
            image = new_canvas

        return image

    def composite_texture_on_view(self, view_name):
        """在指定视图上合成贴图"""
        print(f"Compositing textures for view: {view_name}")

        # 加载底图
        view_image = None
        view_info = self.view_images.get(view_name)
        if view_info and 'imagePath' in view_info:
            view_image = self.load_image(view_info['imagePath'])

        if not view_image:
            # 如果没有底图，创建透明画布
            view_image = Image.new('RGBA', (1024, 1024), (255, 255, 255, 0))

        result_image = view_image.copy()

        # 处理该视图的所有蒙版和贴图
        view_masks = self.mask_images.get(view_name, [])
        view_textures = self.texture_images.get(view_name, [])
        view_transforms = self.transforms.get(view_name, {})

        for i, mask_data in enumerate(view_masks):
            # 创建蒙版
            if isinstance(mask_data, str):
                # 如果是文件路径
                mask = self.load_image(mask_data)
                if mask:
                    mask = mask.convert('L')
            elif isinstance(mask_data, dict):
                # 如果是形状数据
                mask = self.create_mask_from_shape(mask_data, result_image.size)
            else:
                continue

            if not mask:
                continue

            # 查找对应的贴图
            texture_image = None
            if i < len(view_textures):
                texture_data = view_textures[i]
                if isinstance(texture_data, str):
                    texture_image = self.load_image(texture_data)
                elif isinstance(texture_data, dict) and 'imagePath' in texture_data:
                    texture_image = self.load_image(texture_data['imagePath'])

            if not texture_image:
                continue

            # 应用变换
            transform = view_transforms.get(str(i), {})
            texture_image = self.apply_transform(texture_image, transform)

            # 调整贴图尺寸以匹配蒙版区域
            mask_bbox = mask.getbbox()
            if mask_bbox:
                mask_width = mask_bbox[2] - mask_bbox[0]
                mask_height = mask_bbox[3] - mask_bbox[1]
                texture_image = texture_image.resize((mask_width, mask_height), Image.LANCZOS)

                # 创建临时画布用于合成
                temp_canvas = Image.new('RGBA', result_image.size, (0, 0, 0, 0))
                temp_canvas.paste(texture_image, mask_bbox[:2])

                # 应用蒙版合成
                result_image = Image.composite(temp_canvas, result_image, mask)

        return result_image

    def enhance_image(self, image, enhancements=None):
        """图像增强处理"""
        if not enhancements:
            return image

        # 亮度调整
        if 'brightness' in enhancements:
            enhancer = ImageEnhance.Brightness(image)
            image = enhancer.enhance(enhancements['brightness'])

        # 对比度调整
        if 'contrast' in enhancements:
            enhancer = ImageEnhance.Contrast(image)
            image = enhancer.enhance(enhancements['contrast'])

        # 饱和度调整
        if 'saturation' in enhancements:
            enhancer = ImageEnhance.Color(image)
            image = enhancer.enhance(enhancements['saturation'])

        # 锐度调整
        if 'sharpness' in enhancements:
            enhancer = ImageEnhance.Sharpness(image)
            image = enhancer.enhance(enhancements['sharpness'])

        # 模糊效果
        if 'blur' in enhancements and enhancements['blur'] > 0:
            image = image.filter(ImageFilter.GaussianBlur(radius=enhancements['blur']))

        return image

    def process_with_opencv(self, image_path, operations):
        """使用OpenCV进行高级图像处理"""
        # 加载图像
        img = cv2.imread(image_path, cv2.IMREAD_UNCHANGED)
        if img is None:
            return None

        for operation in operations:
            op_type = operation.get('type')
            params = operation.get('params', {})

            if op_type == 'edge_detection':
                # 边缘检测
                gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
                edges = cv2.Canny(gray,
                                 params.get('threshold1', 100),
                                 params.get('threshold2', 200))
                img = cv2.cvtColor(edges, cv2.COLOR_GRAY2BGR)

            elif op_type == 'morphology':
                # 形态学操作
                kernel_size = params.get('kernel_size', 5)
                kernel = np.ones((kernel_size, kernel_size), np.uint8)

                morph_type = params.get('operation', 'open')
                if morph_type == 'open':
                    img = cv2.morphologyEx(img, cv2.MORPH_OPEN, kernel)
                elif morph_type == 'close':
                    img = cv2.morphologyEx(img, cv2.MORPH_CLOSE, kernel)
                elif morph_type == 'erode':
                    img = cv2.erode(img, kernel, iterations=1)
                elif morph_type == 'dilate':
                    img = cv2.dilate(img, kernel, iterations=1)

            elif op_type == 'bilateral_filter':
                # 双边滤波
                img = cv2.bilateralFilter(img, 9, 75, 75)

            elif op_type == 'histogram_equalization':
                # 直方图均衡化
                if len(img.shape) == 3:
                    # 彩色图像
                    yuv = cv2.cvtColor(img, cv2.COLOR_BGR2YUV)
                    yuv[:,:,0] = cv2.equalizeHist(yuv[:,:,0])
                    img = cv2.cvtColor(yuv, cv2.COLOR_YUV2BGR)
                else:
                    # 灰度图像
                    img = cv2.equalizeHist(img)

        # 保存临时结果
        temp_path = os.path.join(self.output_dir, 'temp_opencv.png')
        cv2.imwrite(temp_path, img)

        # 转换为PIL图像
        return Image.open(temp_path)

    def composite_all_views(self):
        """合成所有视图"""
        results = {}
        views = ['front', 'back', 'left', 'right', 'top', 'bottom']

        for view_name in views:
            print(f"Processing view: {view_name}")

            try:
                composite_image = self.composite_texture_on_view(view_name)

                # 应用图像增强
                enhancements = self.config.get('enhancements', {}).get(view_name)
                if enhancements:
                    composite_image = self.enhance_image(composite_image, enhancements)

                # 保存结果
                output_path = os.path.join(self.output_dir, f"{view_name}_composite.png")
                composite_image.save(output_path, 'PNG')

                results[view_name] = {
                    'imagePath': output_path,
                    'size': composite_image.size,
                    'mode': composite_image.mode,
                    'success': True
                }

                print(f"View {view_name} processed successfully")

            except Exception as e:
                print(f"Error processing view {view_name}: {str(e)}")
                results[view_name] = {
                    'success': False,
                    'error': str(e)
                }

        return results

    def run(self):
        """执行完整的合成流程"""
        print("Starting texture composition...")

        try:
            results = self.composite_all_views()

            # 保存结果信息
            results_file = os.path.join(self.output_dir, 'results.json')
            with open(results_file, 'w', encoding='utf-8') as f:
                json.dump(results, f, indent=2, ensure_ascii=False)

            print("Texture composition completed successfully!")
            return True

        except Exception as e:
            print(f"Error in composition process: {str(e)}")
            import traceback
            traceback.print_exc()
            return False

def main():
    """主函数"""
    if len(sys.argv) != 2:
        print("Usage: python texture_composite.py <config_file>")
        sys.exit(1)

    config_file = sys.argv[1]

    if not os.path.exists(config_file):
        print(f"Config file not found: {config_file}")
        sys.exit(1)

    compositor = TextureCompositor(config_file)
    success = compositor.run()
    sys.exit(0 if success else 1)

if __name__ == "__main__":
    main()