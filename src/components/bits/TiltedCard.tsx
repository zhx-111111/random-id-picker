/* 适配自 React Bits TiltedCard（上游为图片卡，这里改成通用倾斜容器，
   用于包裹液态玻璃卡片：指针跟随 3D 倾斜 + 弹簧回正。
   颜色全部走项目 CSS 变量，无硬编码色值。 */
import type { SpringOptions } from 'motion/react';
import { useEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';

export type TiltedCardRotationApi = {
  setRotation: (x: number, y: number) => void;
  getRotation: () => { x: number; y: number };
};

interface TiltedCardProps {
  children: ReactNode;
  captionText?: string;
  scaleOnHover?: number;
  rotateAmplitude?: number;
  showTooltip?: boolean;
  className?: string;
  /** 3D 翻转时显示在背面的内容；不传则不渲染背面 */
  back?: ReactNode;
  /** 旋转只由外部面板控制；卡片本身不响应拖拽，也不会在指针离开后回弹 */
  controlledRotation?: boolean;
  /** 尊重系统「减弱动态效果」：直接渲染children，不做倾斜 */
  disabled?: boolean;
  /** 向父组件暴露旋转角度读取/设置接口 */
  rotationApi?: MutableRefObject<TiltedCardRotationApi | null>;
}

const springValues: SpringOptions = {
  damping: 30,
  stiffness: 100,
  mass: 2,
};

export function TiltedCard({
  children,
  captionText = '',
  scaleOnHover = 1.015,
  rotateAmplitude = 5,
  showTooltip = false,
  className = '',
  back = null,
  controlledRotation = false,
  disabled = false,
  rotationApi: rotationApiRef,
}: TiltedCardProps) {
  const ref = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotateX = useSpring(useMotionValue(0), springValues);
  const rotateY = useSpring(useMotionValue(0), springValues);
  const scale = useSpring(1, springValues);
  const opacity = useSpring(0);
  const rotateCaption = useSpring(0, {
    stiffness: 350,
    damping: 30,
    mass: 1,
  });

  const [lastY, setLastY] = useState(0);

  useEffect(() => {
    if (!rotationApiRef) return;
    rotationApiRef.current = {
      setRotation: (xValue, yValue) => {
        rotateX.set(xValue);
        rotateY.set(yValue);
      },
      getRotation: () => ({ x: rotateX.get(), y: rotateY.get() }),
    };
    return () => {
      rotationApiRef.current = null;
    };
  }, [rotationApiRef, rotateX, rotateY]);

  function handleMouse(e: React.MouseEvent<HTMLDivElement>) {
    if (!ref.current || controlledRotation) return;

    const rect = ref.current.getBoundingClientRect();
    const offsetX = e.clientX - rect.left - rect.width / 2;
    const offsetY = e.clientY - rect.top - rect.height / 2;

    const rotationX = (offsetY / (rect.height / 2)) * -rotateAmplitude;
    const rotationY = (offsetX / (rect.width / 2)) * rotateAmplitude;

    rotateX.set(rotationX);
    rotateY.set(rotationY);

    x.set(e.clientX - rect.left);
    y.set(e.clientY - rect.top);

    const velocityY = offsetY - lastY;
    rotateCaption.set(-velocityY * 0.6);
    setLastY(offsetY);
  }

  function handleMouseEnter() {
    scale.set(scaleOnHover);
    opacity.set(1);
  }

  function handleMouseLeave() {
    opacity.set(0);
    scale.set(1);
    if (!controlledRotation) {
      rotateX.set(0);
      rotateY.set(0);
      rotateCaption.set(0);
    }
  }

  if (disabled) {
    return <div className={'relative w-full ' + className}>{children}</div>;
  }

  return (
    <div
      ref={ref}
      className={'relative w-full [perspective:1200px] ' + className}
      onMouseMove={handleMouse}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <motion.div className="relative [transform-style:preserve-3d]" style={{ rotateX, rotateY, scale }}>
        <div className="tilt-face tilt-front">{children}</div>
        {back ? <div className="tilt-face tilt-back">{back}</div> : null}
      </motion.div>

      {showTooltip ? (
        <motion.div
          className="pointer-events-none absolute left-0 top-0 rounded-[4px] px-[10px] py-[4px] text-[10px] opacity-0 z-[3] hidden sm:block"
          style={{
            x,
            y,
            opacity,
            rotate: rotateCaption,
            background: 'var(--text)',
            color: 'var(--pg-bg)',
          }}
        >
          {captionText}
        </motion.div>
      ) : null}
    </div>
  );
}
