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

import { useCallback, useEffect, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import {
  SupersetClient,
  FeatureFlag,
  isFeatureEnabled,
  getClientErrorObject,
} from '@superset-ui/core';
import { css, useTheme, styled } from '@apache-superset/core/theme';
import { useToasts } from 'src/components/MessageToasts/withToasts';
import { UserWithPermissionsAndRoles } from 'src/types/bootstrapTypes';
import { ensureAppRoot } from 'src/utils/navigationUtils';
import {
  UserInfoEditModal,
  UserInfoResetPasswordModal,
} from 'src/features/userInfo/UserInfoModal';
import { ProfilePicCropModal } from 'src/features/userInfo/ProfilePicCropModal';
import {
  Button,
  Icons,
  Collapse,
  Descriptions,
  Tag,
} from '@superset-ui/core/components';
import { ApiKeyList } from 'src/features/apiKeys/ApiKeyList';
import { useHscNavContext } from 'src/features/home/PortalSidebar';

const StyledHeader = styled.div`
  ${({ theme }) => css`
    margin-bottom: ${theme.sizeUnit * 5}px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    flex-wrap: wrap;
  `}
`;

const PageTitle = styled.h1`
  ${({ theme }) => css`
    margin: 0;
    font-size: 22px;
    font-weight: 800;
    color: ${theme.colorText};
    line-height: 1.25;
  `}
`;

const AccountActionsRow = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const DescriptionsContainer = styled.section`
  ${({ theme }) => css`
    padding: ${theme.sizeUnit * 4}px ${theme.sizeUnit * 5}px;
    background-color: ${theme.colorBgContainer};
    border: 1px solid ${theme.colorBorderSecondary};
    border-radius: 14px;
  `}
`;

const StyledLayout = styled.div`
  max-width: 960px;
  width: 100%;
  margin: 0 auto;
  padding: 24px 20px 44px;
  box-sizing: border-box;
`;

const DescriptionTitle = styled.span`
  font-weight: ${({ theme }) => theme.fontWeightStrong};
`;

const ProfilePhotoCard = styled.section`
  ${({ theme }) => css`
    margin-bottom: ${theme.sizeUnit * 5}px;
    padding: ${theme.sizeUnit * 5}px ${theme.sizeUnit * 6}px;
    background-color: ${theme.colorBgContainer};
    border: 1px solid ${theme.colorBorderSecondary};
    border-radius: 14px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    flex-wrap: wrap;
  `}
`;

const ProfilePhotoLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 18px;
  min-width: 0;
`;

const ProfileAvatarButton = styled.button`
  ${({ theme }) => css`
    position: relative;
    width: 88px;
    height: 88px;
    border-radius: 50%;
    border: 2px solid ${theme.colorBorderSecondary};
    background: var(--hsc-avatar-bg, ${theme.colorPrimary});
    color: #ffffff;
    padding: 0;
    cursor: pointer;
    overflow: hidden;
    flex: 0 0 auto;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 32px;
    box-shadow: 0 4px 14px rgba(15, 23, 42, 0.14);
    transition: transform 0.16s ease, box-shadow 0.16s ease;

    &:hover {
      transform: scale(1.03);
      box-shadow: 0 8px 20px rgba(15, 23, 42, 0.22);
    }

    &:hover .hsc-avatar-overlay {
      opacity: 1;
    }

    &:focus-visible {
      outline: 2px solid ${theme.colorPrimary};
      outline-offset: 2px;
    }
  `}
`;

const ProfileAvatarImg = styled.img`
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
`;

const ProfileAvatarOverlay = styled.span`
  position: absolute;
  inset: 0;
  background: rgba(15, 23, 42, 0.56);
  color: #ffffff;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transition: opacity 0.16s ease;
`;

const ProfileIdentity = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
`;

const ProfileFullName = styled.div`
  ${({ theme }) => css`
    font-size: 18px;
    font-weight: 700;
    color: ${theme.colorText};
    line-height: 1.25;
  `}
`;

const ProfileMetaRow = styled.div`
  ${({ theme }) => css`
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 13px;
    color: ${theme.colorTextSecondary};
  `}
`;

const ProfilePhotoActions = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 8px;

  @media (max-width: 640px) {
    align-items: flex-start;
  }
`;

const ProfileButtonRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
`;

const ProfileBucketHint = styled.div`
  ${({ theme }) => css`
    font-size: 11px;
    color: ${theme.colorTextTertiary};
  `}
`;

enum ModalType {
  ResetPassword = 'resetPassword',
  Edit = 'edit',
}

export function UserInfo({ user }: { user: UserWithPermissionsAndRoles }) {
  const theme = useTheme();
  const nav = useHscNavContext();
  const [modalState, setModalState] = useState({
    resetPassword: false,
    edit: false,
  });
  const openModal = (type: ModalType) =>
    setModalState(prev => ({ ...prev, [type]: true }));
  const closeModal = (type: ModalType) =>
    setModalState(prev => ({ ...prev, [type]: false }));
  const { addDangerToast, addSuccessToast } = useToasts();
  const [userDetails, setUserDetails] = useState(user);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [s3Bucket, setS3Bucket] = useState<string>('superset-ryobilao-profile-pic');
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [removingPhoto, setRemovingPhoto] = useState(false);

  const loadProfilePic = useCallback(() => {
    SupersetClient.get({ endpoint: '/hsc/profile-pic' })
      .then(({ json }) => {
        setAvatarUrl(json?.avatar_url || null);
        setAvatarImgFailed(false);
        if (json?.s3_bucket) setS3Bucket(json.s3_bucket);
      })
      .catch(() => {
        /* ignore fetch failures */
      });
  }, []);

  const handleRemovePhoto = async () => {
    setRemovingPhoto(true);
    try {
      await SupersetClient.delete({ endpoint: '/hsc/profile-pic' });
      setAvatarUrl(null);
      setAvatarImgFailed(false);
      window.dispatchEvent(
        new CustomEvent('hsc-avatar-updated', { detail: { avatarUrl: null } }),
      );
      addSuccessToast(t('Profile picture removed.'));
    } catch (error) {
      const parsed = await getClientErrorObject(error);
      addDangerToast(
        parsed?.error || parsed?.message || t('Failed to remove profile picture.'),
      );
    } finally {
      setRemovingPhoto(false);
    }
  };

  const getUserDetails = useCallback(() => {
    SupersetClient.get({ endpoint: '/api/v1/me/' })
      .then(({ json }) => {
        const transformedUser = {
          ...json.result,
          firstName: json.result.first_name,
          lastName: json.result.last_name,
        };
        setUserDetails(transformedUser);
      })
      .catch(error => {
        addDangerToast(`${t('Failed to fetch user info')}:`, error);
      });
  }, [userDetails]);

  useEffect(() => {
    getUserDetails();
    loadProfilePic();
  }, []);

  const fullName =
    `${userDetails.firstName || ''} ${userDetails.lastName || ''}`.trim() ||
    user.username;
  const roleNames = user.roles ? Object.keys(user.roles) : [];

  return (
    <StyledLayout>
      <StyledHeader>
        <PageTitle>{t('Your user information')}</PageTitle>
        <AccountActionsRow>
          <Button
            buttonStyle="secondary"
            onClick={() => {
              window.location.assign(ensureAppRoot('/homepage/menu-settings'));
            }}
          >
            <Icons.SettingOutlined
              iconSize="m"
              css={css`
                margin-right: 6px;
                vertical-align: middle;
              `}
            />
            {nav.labels.settings || t('Portal Settings')}
          </Button>
          <Button
            buttonStyle="secondary"
            data-test="reset-password-button"
            onClick={() => openModal(ModalType.ResetPassword)}
          >
            <Icons.LockOutlined
              iconColor={theme.colorPrimary}
              iconSize="m"
              css={css`
                margin-right: 6px;
                vertical-align: middle;
              `}
            />
            {t('Reset my password')}
          </Button>
          <Button
            buttonStyle="primary"
            data-test="edit-user-button"
            onClick={() => openModal(ModalType.Edit)}
          >
            <Icons.FormOutlined
              iconSize="m"
              css={css`
                margin-right: 6px;
                vertical-align: middle;
              `}
            />
            {t('Edit user')}
          </Button>
        </AccountActionsRow>
      </StyledHeader>
      <ProfilePhotoCard data-test="profile-photo-card">
        <ProfilePhotoLeft>
          <ProfileAvatarButton
            type="button"
            data-test="profile-avatar-trigger"
            aria-label={
              nav.labels.update_profile_picture || t('Update profile picture')
            }
            onClick={() => setShowPhotoModal(true)}
          >
            {avatarUrl && !avatarImgFailed ? (
              <ProfileAvatarImg
                src={ensureAppRoot(avatarUrl)}
                alt={fullName}
                onError={() => setAvatarImgFailed(true)}
              />
            ) : (
              <Icons.UserOutlined />
            )}
            <ProfileAvatarOverlay className="hsc-avatar-overlay">
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width="24"
                height="24"
                fill="currentColor"
              >
                <path d="M9 2L7.17 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2h-3.17L15 2H9zm3 15c-2.76 0-5-2.24-5-5s2.24-5 5-5 5 2.24 5 5-2.24 5-5 5z" />
              </svg>
            </ProfileAvatarOverlay>
          </ProfileAvatarButton>
          <ProfileIdentity>
            <ProfileFullName>{fullName}</ProfileFullName>
            <ProfileMetaRow>
              <span>@{user.username}</span>
              {roleNames.map(role => (
                <Tag key={role} color="blue">
                  {role}
                </Tag>
              ))}
            </ProfileMetaRow>
          </ProfileIdentity>
        </ProfilePhotoLeft>
        <ProfilePhotoActions>
          <ProfileButtonRow>
            <Button
              buttonStyle="primary"
              data-test="upload-profile-pic-button"
              onClick={() => setShowPhotoModal(true)}
            >
              <Icons.UploadOutlined
                iconSize="s"
                css={css`
                  margin-right: 6px;
                  vertical-align: middle;
                `}
              />
              {nav.labels.upload_photo || t('Upload photo')}
            </Button>
            {avatarUrl && (
              <Button
                buttonStyle="secondary"
                data-test="remove-profile-pic-button"
                loading={removingPhoto}
                onClick={handleRemovePhoto}
              >
                <Icons.DeleteOutlined
                  iconSize="s"
                  css={css`
                    margin-right: 6px;
                    vertical-align: middle;
                  `}
                />
                {nav.labels.remove_photo || t('Remove')}
              </Button>
            )}
          </ProfileButtonRow>
          <ProfileBucketHint>
            {t('JPG, PNG, WebP (max 5 MB) • S3: %s', s3Bucket)}
          </ProfileBucketHint>
        </ProfilePhotoActions>
      </ProfilePhotoCard>
      <DescriptionsContainer>
        <Collapse
          defaultActiveKey={[
            'userInfo',
            'personalInfo',
            ...(isFeatureEnabled(FeatureFlag.FabApiKeyEnabled)
              ? ['apiKeys']
              : []),
          ]}
          ghost
        >
          <Collapse.Panel
            header={<DescriptionTitle>{t('User info')}</DescriptionTitle>}
            key="userInfo"
          >
            <Descriptions
              bordered
              size="small"
              column={1}
              labelStyle={{ width: '120px' }}
            >
              <Descriptions.Item label={t('User Name')}>
                {user.username}
              </Descriptions.Item>
              <Descriptions.Item label={t('Is Active?')}>
                {user.isActive ? t('Yes') : t('No')}
              </Descriptions.Item>
              <Descriptions.Item label={t('Roles')}>
                {user.roles ? Object.keys(user.roles).join(', ') : t('None')}
              </Descriptions.Item>
              <Descriptions.Item label={t('Groups')}>
                {user.groups.length ? user.groups.join(', ') : t('None')}
              </Descriptions.Item>
              <Descriptions.Item label={t('Login count')}>
                {user.loginCount}
              </Descriptions.Item>
            </Descriptions>
          </Collapse.Panel>
          <Collapse.Panel
            header={<DescriptionTitle>{t('Personal info')}</DescriptionTitle>}
            key="personalInfo"
          >
            <Descriptions
              bordered
              size="small"
              column={1}
              labelStyle={{ width: '120px' }}
            >
              <Descriptions.Item label={t('First Name')}>
                {userDetails.firstName}
              </Descriptions.Item>
              <Descriptions.Item label={t('Last Name')}>
                {userDetails.lastName}
              </Descriptions.Item>
              <Descriptions.Item label={t('Email')}>
                {user.email}
              </Descriptions.Item>
            </Descriptions>
          </Collapse.Panel>
          {isFeatureEnabled(FeatureFlag.FabApiKeyEnabled) && (
            <Collapse.Panel
              header={<DescriptionTitle>{t('API Keys')}</DescriptionTitle>}
              key="apiKeys"
            >
              <ApiKeyList />
            </Collapse.Panel>
          )}
        </Collapse>
      </DescriptionsContainer>
      {modalState.resetPassword && (
        <UserInfoResetPasswordModal
          onHide={() => closeModal(ModalType.ResetPassword)}
          show={modalState.resetPassword}
          onSave={() => {
            closeModal(ModalType.ResetPassword);
          }}
        />
      )}
      {modalState.edit && (
        <UserInfoEditModal
          onHide={() => closeModal(ModalType.Edit)}
          show={modalState.edit}
          onSave={() => {
            closeModal(ModalType.Edit);
            getUserDetails();
          }}
          user={userDetails}
        />
      )}
      <ProfilePicCropModal
        show={showPhotoModal}
        onHide={() => setShowPhotoModal(false)}
        onUploaded={nextUrl => {
          setAvatarUrl(nextUrl);
          setAvatarImgFailed(false);
        }}
        bucketName={s3Bucket}
      />
    </StyledLayout>
  );
}

export default UserInfo;
