/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  DragEvent,
  PointerEvent,
  WheelEvent,
} from 'react';
import { t } from '@apache-superset/core/translation';
import { styled, css, useTheme } from '@apache-superset/core/theme';
import { SupersetClient, getClientErrorObject } from '@superset-ui/core';
import { Modal, Button, Slider, Icons } from '@superset-ui/core/components';
import { useToasts } from 'src/components/MessageToasts/withToasts';
import { useHscNavContext } from 'src/features/home/PortalSidebar';

export interface ProfilePicCropModalProps {
  show: boolean;
  onHide: () => void;
  onUploaded: (avatarUrl: string) => void;
  bucketName?: string;
}

const STAGE_SIZE = 300;
const CROP_DIAMETER = 240;
const OUTPUT_SIZE = 256;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const Dropzone = styled.div<{ $dragging: boolean }>`
  ${({ theme, $dragging }) => css`
    border: 2px dashed ${$dragging ? theme.colorPrimary : theme.colorBorder};
    border-radius: 14px;
    background: ${$dragging ? theme.colorPrimaryBg : theme.colorBgLayout};
    padding: 38px 24px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    transition:
      border-color 0.16s ease,
      background 0.16s ease;

    &:hover {
      border-color: ${theme.colorPrimary};
    }
  `}
`;

const DropIconCircle = styled.div`
  ${({ theme }) => css`
    width: 52px;
    height: 52px;
    border-radius: 50%;
    background: ${theme.colorPrimaryBg};
    color: ${theme.colorPrimary};
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 22px;
  `}
`;

const CropWorkspace = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 20px;
  align-items: flex-start;
  justify-content: center;
`;

const StageWrap = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
`;

const CropCanvas = styled.canvas<{ $grabbing: boolean }>`
  width: ${STAGE_SIZE}px;
  height: ${STAGE_SIZE}px;
  border-radius: 14px;
  touch-action: none;
  user-select: none;
  cursor: ${({ $grabbing }) => ($grabbing ? 'grabbing' : 'grab')};
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22);
`;

const ControlsRow = styled.div`
  width: ${STAGE_SIZE}px;
  display: flex;
  flex-direction: column;
  gap: 10px;
`;

const ZoomBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const ZoomLabel = styled.span`
  ${({ theme }) => css`
    font-size: 12px;
    font-weight: 600;
    color: ${theme.colorTextSecondary};
    min-width: 40px;
    text-align: right;
  `}
`;

const ActionToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
`;

const PreviewColumn = styled.div`
  ${({ theme }) => css`
    flex: 1 1 160px;
    min-width: 160px;
    max-width: 210px;
    background: ${theme.colorBgLayout};
    border: 1px solid ${theme.colorBorderSecondary};
    border-radius: 12px;
    padding: 14px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 14px;
    text-align: center;
  `}
`;

const PreviewTitle = styled.div`
  ${({ theme }) => css`
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: ${theme.colorTextSecondary};
  `}
`;

const PreviewRow = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
`;

const PreviewCircleCanvas = styled.canvas<{ $size: number }>`
  ${({ theme, $size }) => css`
    width: ${$size}px;
    height: ${$size}px;
    border-radius: 50%;
    border: 2px solid ${theme.colorBorder};
    background: #ffffff;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
  `}
`;

const PreviewSubLabel = styled.span`
  ${({ theme }) => css`
    font-size: 11px;
    color: ${theme.colorTextSecondary};
  `}
`;

const ErrorBanner = styled.div`
  ${({ theme }) => css`
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: 8px;
    background: ${theme.colorErrorBg};
    border: 1px solid ${theme.colorErrorBorder};
    color: ${theme.colorErrorText};
    font-size: 13px;
    font-weight: 500;
  `}
`;

function clampOffset(
  img: HTMLImageElement,
  zoom: number,
  rotation: number,
  x: number,
  y: number,
): { x: number; y: number } {
  const nw = img.naturalWidth || 1;
  const nh = img.naturalHeight || 1;
  const effW = rotation % 180 === 0 ? nw : nh;
  const effH = rotation % 180 === 0 ? nh : nw;
  const baseScale = CROP_DIAMETER / Math.min(effW, effH);
  const scale = baseScale * zoom;
  const maxX = Math.max(0, (effW * scale - CROP_DIAMETER) / 2);
  const maxY = Math.max(0, (effH * scale - CROP_DIAMETER) / 2);
  return {
    x: Math.max(-maxX, Math.min(maxX, x)),
    y: Math.max(-maxY, Math.min(maxY, y)),
  };
}

function drawCroppedToCanvas(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  size: number,
  zoom: number,
  rotation: number,
  offsetX: number,
  offsetY: number,
) {
  const nw = img.naturalWidth || 1;
  const nh = img.naturalHeight || 1;
  const effW = rotation % 180 === 0 ? nw : nh;
  const effH = rotation % 180 === 0 ? nh : nw;
  const baseScale = CROP_DIAMETER / Math.min(effW, effH);
  const scale = baseScale * zoom;
  const ratio = size / CROP_DIAMETER;

  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);
  ctx.translate(size / 2 + offsetX * ratio, size / 2 + offsetY * ratio);
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.scale(scale * ratio, scale * ratio);
  ctx.drawImage(img, -nw / 2, -nh / 2);
  ctx.restore();
}

export function ProfilePicCropModal({
  show,
  onHide,
  onUploaded,
  bucketName = 'superset-ryobilao-profile-pic',
}: ProfilePicCropModalProps) {
  const theme = useTheme();
  const nav = useHscNavContext();
  const { addSuccessToast, addDangerToast } = useToasts();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement>(null);
  const previewLgRef = useRef<HTMLCanvasElement>(null);
  const previewSmRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ active: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const [loadedImg, setLoadedImg] = useState<HTMLImageElement | null>(null);
  const [isGif, setIsGif] = useState(false);
  const [gifDataUrl, setGifDataUrl] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const resetAll = useCallback(() => {
    setLoadedImg(null);
    setIsGif(false);
    setGifDataUrl(null);
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
    setErrorMsg(null);
    setUploading(false);
    setIsDraggingFile(false);
    setIsPanning(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  useEffect(() => {
    if (!show) {
      resetAll();
    }
  }, [show, resetAll]);

  const handleSelectFile = useCallback((file: File | null | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    if (!ACCEPTED_TYPES.has(file.type.toLowerCase())) {
      setErrorMsg(
        t(
          'Unsupported file type. Please choose a JPG, PNG, WebP, or GIF image.',
        ),
      );
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setErrorMsg(
        t('Image is larger than 5 MB. Please choose a smaller file.'),
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setErrorMsg(t('Could not read the selected image.'));
        return;
      }
      const gif = file.type.toLowerCase() === 'image/gif';
      setIsGif(gif);
      setGifDataUrl(gif ? dataUrl : null);
      const img = new Image();
      img.onload = () => {
        setLoadedImg(img);
        setZoom(1);
        setRotation(0);
        setOffset({ x: 0, y: 0 });
      };
      img.onerror = () => {
        setErrorMsg(t('Invalid image file.'));
      };
      img.src = dataUrl;
    };
    reader.onerror = () => {
      setErrorMsg(t('Could not read the selected image.'));
    };
    reader.readAsDataURL(file);
  }, []);

  // Draw stage + live circular previews whenever crop state changes
  useEffect(() => {
    if (!loadedImg || !stageCanvasRef.current) return;
    const canvas = stageCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const nw = loadedImg.naturalWidth || 1;
    const nh = loadedImg.naturalHeight || 1;
    const effW = rotation % 180 === 0 ? nw : nh;
    const effH = rotation % 180 === 0 ? nh : nw;
    const baseScale = CROP_DIAMETER / Math.min(effW, effH);
    const scale = baseScale * zoom;

    ctx.clearRect(0, 0, STAGE_SIZE, STAGE_SIZE);
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, STAGE_SIZE, STAGE_SIZE);

    ctx.save();
    ctx.translate(STAGE_SIZE / 2 + offset.x, STAGE_SIZE / 2 + offset.y);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(scale, scale);
    ctx.drawImage(loadedImg, -nw / 2, -nh / 2);
    ctx.restore();

    // Circular mask outside crop hole using evenodd fill
    const r = CROP_DIAMETER / 2;
    const cx = STAGE_SIZE / 2;
    const cy = STAGE_SIZE / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, STAGE_SIZE, STAGE_SIZE);
    ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(10, 14, 24, 0.58)';
    ctx.fill('evenodd');
    ctx.restore();

    // Crisp circular crop border + subtle grid while panning
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 2;
    ctx.stroke();

    if (isPanning) {
      ctx.clip();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      for (const frac of [-1 / 3, 1 / 3]) {
        ctx.beginPath();
        ctx.moveTo(cx + frac * r, cy - r);
        ctx.lineTo(cx + frac * r, cy + r);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - r, cy + frac * r);
        ctx.lineTo(cx + r, cy + frac * r);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Update live previews
    for (const [ref, pSize] of [
      [previewLgRef, 72],
      [previewSmRef, 32],
    ] as const) {
      const pCanvas = ref.current;
      if (!pCanvas) continue;
      const pCtx = pCanvas.getContext('2d');
      if (!pCtx) continue;
      drawCroppedToCanvas(
        pCtx,
        loadedImg,
        pSize,
        zoom,
        rotation,
        offset.x,
        offset.y,
      );
    }
  }, [loadedImg, zoom, rotation, offset, isPanning]);

  const handleZoomChange = useCallback(
    (nextZoom: number) => {
      const clampedZ = Math.max(1, Math.min(3, Number(nextZoom.toFixed(2))));
      setZoom(clampedZ);
      if (loadedImg) {
        setOffset(prev =>
          clampOffset(loadedImg, clampedZ, rotation, prev.x, prev.y),
        );
      }
    },
    [loadedImg, rotation],
  );

  const handleRotate = useCallback(() => {
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    if (loadedImg) {
      setOffset(prev => clampOffset(loadedImg, zoom, nextRot, -prev.y, prev.x));
    }
  }, [loadedImg, rotation, zoom]);

  const handleResetCrop = useCallback(() => {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, []);

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!loadedImg) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
    setIsPanning(true);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || !loadedImg) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setOffset(
      clampOffset(
        loadedImg,
        zoom,
        rotation,
        dragRef.current.origX + dx,
        dragRef.current.origY + dy,
      ),
    );
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      setIsPanning(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
    }
  };

  const handleWheel = (e: WheelEvent<HTMLCanvasElement>) => {
    if (!loadedImg) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.1 : -0.1;
    handleZoomChange(zoom + delta);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer?.files?.[0];
    handleSelectFile(file);
  };

  const handleSaveAndUpload = async () => {
    if (!loadedImg) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      let dataUrl = '';
      if (isGif && gifDataUrl) {
        dataUrl = gifDataUrl;
      } else {
        const outCanvas = document.createElement('canvas');
        outCanvas.width = OUTPUT_SIZE;
        outCanvas.height = OUTPUT_SIZE;
        const outCtx = outCanvas.getContext('2d');
        if (!outCtx) {
          throw new Error(t('Could not create image encoder canvas.'));
        }
        drawCroppedToCanvas(
          outCtx,
          loadedImg,
          OUTPUT_SIZE,
          zoom,
          rotation,
          offset.x,
          offset.y,
        );
        dataUrl = outCanvas.toDataURL('image/jpeg', 0.92);
      }
      const { json } = await SupersetClient.post({
        endpoint: '/hsc/profile-pic',
        jsonPayload: { image: dataUrl },
      });
      const avatarUrl = json?.avatar_url;
      if (!avatarUrl) {
        throw new Error(t('Upload succeeded but no avatar URL was returned.'));
      }
      window.dispatchEvent(
        new CustomEvent('hsc-avatar-updated', { detail: { avatarUrl } }),
      );
      addSuccessToast(t('Profile picture updated.'));
      onUploaded(avatarUrl);
      onHide();
    } catch (err) {
      const parsed = await getClientErrorObject(err);
      const msg =
        parsed?.error ||
        parsed?.message ||
        (err instanceof Error ? err.message : null) ||
        t('Failed to upload profile picture.');
      setErrorMsg(String(msg));
      addDangerToast(String(msg));
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      show={show}
      onHide={onHide}
      title={nav.labels.update_profile_picture || t('Update profile picture')}
      width={loadedImg ? 600 : 480}
      destroyOnHidden
      footer={
        <>
          <Button buttonStyle="secondary" onClick={onHide} disabled={uploading}>
            {t('Cancel')}
          </Button>
          {loadedImg && (
            <Button
              buttonStyle="primary"
              onClick={handleSaveAndUpload}
              loading={uploading}
              data-test="save-cropped-profile-pic"
            >
              {nav.labels.save_and_upload || t('Save & upload')}
            </Button>
          )}
        </>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        data-test="profile-pic-file-input"
        style={{ display: 'none' }}
        onChange={e => handleSelectFile(e.target.files?.[0])}
      />

      {!loadedImg ? (
        <Dropzone
          $dragging={isDraggingFile}
          onClick={() => fileInputRef.current?.click()}
          onDragOver={e => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={handleDrop}
        >
          <DropIconCircle>
            <Icons.UploadOutlined />
          </DropIconCircle>
          <div
            style={{ fontWeight: 700, fontSize: 15, color: theme.colorText }}
          >
            {t('Click to upload or drag & drop an image')}
          </div>
          <div style={{ fontSize: 12, color: theme.colorTextSecondary }}>
            {t('JPG, PNG, WebP or GIF (max 5 MB)')}
          </div>
          <div style={{ fontSize: 11, color: theme.colorTextTertiary }}>
            {t('Cropped to 256×256 and stored in S3 (%s)', bucketName)}
          </div>
        </Dropzone>
      ) : (
        <CropWorkspace>
          <StageWrap>
            <CropCanvas
              ref={stageCanvasRef}
              width={STAGE_SIZE}
              height={STAGE_SIZE}
              $grabbing={!isGif && isPanning}
              data-test="profile-pic-crop-canvas"
              onPointerDown={isGif ? undefined : handlePointerDown}
              onPointerMove={isGif ? undefined : handlePointerMove}
              onPointerUp={isGif ? undefined : handlePointerUp}
              onPointerCancel={isGif ? undefined : handlePointerUp}
              onWheel={isGif ? undefined : handleWheel}
            />
            <ControlsRow style={{ display: isGif ? 'none' : 'flex' }}>
              <ZoomBar>
                <Button
                  buttonStyle="tertiary"
                  buttonSize="small"
                  aria-label={nav.labels.zoom_out || t('Zoom out')}
                  onClick={() => handleZoomChange(zoom - 0.15)}
                  disabled={zoom <= 1}
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    width="14"
                    height="14"
                    fill="currentColor"
                  >
                    <path d="M5 11h14v2H5z" />
                  </svg>
                </Button>
                <div style={{ flex: 1 }}>
                  <Slider
                    min={1}
                    max={3}
                    step={0.02}
                    value={zoom}
                    onChange={val => {
                      if (typeof val === 'number') handleZoomChange(val);
                    }}
                    tooltip={{
                      formatter: v => `${Math.round((v || 1) * 100)}%`,
                    }}
                  />
                </div>
                <Button
                  buttonStyle="tertiary"
                  buttonSize="small"
                  aria-label={nav.labels.zoom_in || t('Zoom in')}
                  onClick={() => handleZoomChange(zoom + 0.15)}
                  disabled={zoom >= 3}
                >
                  <Icons.PlusOutlined iconSize="xs" />
                </Button>
                <ZoomLabel>{Math.round(zoom * 100)}%</ZoomLabel>
              </ZoomBar>
              <ActionToolbar>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Button
                    buttonStyle="secondary"
                    buttonSize="small"
                    data-test="profile-pic-rotate-btn"
                    onClick={handleRotate}
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      width="13"
                      height="13"
                      fill="currentColor"
                      style={{ marginRight: 5 }}
                    >
                      <path d="M15.55 5.55L11 1v3.07C7.06 4.56 4 7.92 4 12s3.05 7.44 7 7.93v-2.02c-2.84-.48-5-2.94-5-5.91 0-2.96 2.16-5.43 5-5.91V10l4.55-4.45zM19.93 11c-.17-1.39-.72-2.73-1.62-3.89l-1.42 1.42c.54.75.88 1.6 1.02 2.47h2.02zM13 17.9v2.02c1.39-.17 2.74-.71 3.9-1.61l-1.44-1.44c-.75.54-1.59.89-2.46 1.03zm3.89-2.42l1.42 1.41c.9-1.16 1.45-2.5 1.62-3.89h-2.02c-.14.87-.48 1.72-1.02 2.48z" />
                    </svg>
                    {nav.labels.rotate_90 || t('Rotate 90°')}
                  </Button>
                  <Button
                    buttonStyle="tertiary"
                    buttonSize="small"
                    onClick={handleResetCrop}
                  >
                    {t('Reset')}
                  </Button>
                </div>
                <Button
                  buttonStyle="link"
                  buttonSize="small"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {nav.labels.change_image || t('Change image')}
                </Button>
              </ActionToolbar>
            </ControlsRow>
            {isGif && (
              <ControlsRow style={{ justifyContent: 'space-between' }}>
                <div style={{ fontSize: 12, color: theme.colorTextSecondary }}>
                  {t(
                    'GIF animation is kept; the image is center-cropped to 256×256.',
                  )}
                </div>
                <Button
                  buttonStyle="link"
                  buttonSize="small"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {nav.labels.change_image || t('Change image')}
                </Button>
              </ControlsRow>
            )}
          </StageWrap>

          <PreviewColumn>
            <PreviewTitle>{t('Preview')}</PreviewTitle>
            <PreviewRow>
              <PreviewCircleCanvas
                ref={previewLgRef}
                width={72}
                height={72}
                $size={72}
              />
              <PreviewSubLabel>{t('Profile')}</PreviewSubLabel>
            </PreviewRow>
            <PreviewRow>
              <PreviewCircleCanvas
                ref={previewSmRef}
                width={32}
                height={32}
                $size={32}
              />
              <PreviewSubLabel>{t('Topbar')}</PreviewSubLabel>
            </PreviewRow>
            <div style={{ fontSize: 11, color: theme.colorTextTertiary }}>
              {isGif
                ? t(
                    'This preview shows the first frame; the uploaded GIF animates.',
                  )
                : nav.labels.profile_pic_hint ||
                  t('Drag image to position, scroll or slide to zoom.')}
            </div>
          </PreviewColumn>
        </CropWorkspace>
      )}

      {errorMsg && <ErrorBanner role="alert">{errorMsg}</ErrorBanner>}
    </Modal>
  );
}

export default ProfilePicCropModal;
