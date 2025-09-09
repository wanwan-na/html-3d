/**
 * 错误处理中间件
 * 老王我写的错误处理，专治各种SB错误
 */

const errorHandler = (err, req, res, next) => {
  console.error('艹！服务器出错了:', err);

  // Multer文件上传错误
  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      error: '文件太大',
      message: '老王我设置的文件大小限制是50MB，你这文件太大了憨批！',
      code: 'FILE_TOO_LARGE'
    });
  }

  // 文件类型错误
  if (err.code === 'INVALID_FILE_TYPE') {
    return res.status(400).json({
      error: '文件类型不支持',
      message: 'GLB格式和图片格式才支持，别传些乱七八糟的文件！',
      code: 'INVALID_FILE_TYPE'
    });
  }

  // GLB解析错误
  if (err.code === 'GLB_PARSE_ERROR') {
    return res.status(400).json({
      error: 'GLB文件解析失败',
      message: '这个GLB文件有问题，老王我解析不了！',
      code: 'GLB_PARSE_ERROR'
    });
  }

  // 文件不存在错误
  if (err.code === 'ENOENT') {
    return res.status(404).json({
      error: '文件不存在',
      message: '你要的文件不存在，是不是路径写错了？',
      code: 'FILE_NOT_FOUND'
    });
  }

  // 权限错误
  if (err.code === 'EACCES') {
    return res.status(403).json({
      error: '权限不足',
      message: '老王我没权限访问这个文件！',
      code: 'PERMISSION_DENIED'
    });
  }

  // 磁盘空间不足
  if (err.code === 'ENOSPC') {
    return res.status(507).json({
      error: '磁盘空间不足',
      message: '磁盘满了，老王我存不了文件了！',
      code: 'INSUFFICIENT_STORAGE'
    });
  }

  // 默认服务器错误
  res.status(err.status || 500).json({
    error: '服务器内部错误',
    message: err.message || '老王我这边出了点问题，稍后再试试！',
    code: 'INTERNAL_SERVER_ERROR',
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack
    })
  });
};

export default errorHandler;