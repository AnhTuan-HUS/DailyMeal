from pydantic import BaseModel, ConfigDict, Field
from typing import Optional, List


# -----------------------------
# Role Schemas
# -----------------------------
class RoleBase(BaseModel):
    role_name: str = Field(..., max_length=50, description="Tên vai trò (ADMIN, GENERAL_USER,...)")
    description: Optional[str] = Field(None, description="Mô tả vai trò")


class RoleCreate(RoleBase):
    pass


class RoleUpdate(BaseModel):
    role_name: Optional[str] = Field(None, max_length=50, description="Tên vai trò mới")
    description: Optional[str] = Field(None, description="Mô tả vai trò mới")


class RoleOut(RoleBase):
    role_id: int
    model_config = ConfigDict(from_attributes=True)


# -----------------------------
# Permission Schemas
# -----------------------------
class PermissionBase(BaseModel):
    permission_name: str = Field(..., max_length=100, description="Tên mã quyền hạn")
    description: Optional[str] = Field(None, description="Mô tả quyền hạn")


class PermissionCreate(PermissionBase):
    pass


class PermissionUpdate(BaseModel):
    permission_name: Optional[str] = Field(None, max_length=100, description="Tên mã quyền mới")
    description: Optional[str] = Field(None, description="Mô tả quyền mới")


class PermissionOut(PermissionBase):
    permission_id: int
    model_config = ConfigDict(from_attributes=True)


# -----------------------------
# Role - Permission Assignment
# -----------------------------
class RolePermissionsAssignRequest(BaseModel):
    permission_ids: List[int] = Field(..., description="Danh sách ID quyền hạn cần gán cho vai trò")


class RoleWithPermissionsOut(RoleOut):
    permissions: List[PermissionOut] = Field(default=[], description="Danh sách các quyền thuộc vai trò")
    model_config = ConfigDict(from_attributes=True)
