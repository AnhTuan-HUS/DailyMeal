import re
from pydantic import BaseModel, ConfigDict, Field, field_validator
from typing import Optional, List


def _normalize_and_validate_role_name(v: str) -> str:
    """Chuẩn hóa chữ hoa và kiểm tra định dạng tên vai trò."""
    cleaned = v.strip().upper()
    if not cleaned:
        raise ValueError("Tên vai trò không được để trống")
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", cleaned):
        raise ValueError(
            "Tên vai trò chỉ được chứa chữ cái, số, dấu '_' và phải bắt đầu bằng chữ cái"
        )
    return cleaned


# -----------------------------
# Role Schemas
# -----------------------------
class RoleBase(BaseModel):
    role_name: str = Field(..., min_length=1, max_length=50, description="Tên vai trò (ADMIN, GENERAL_USER,...)")
    description: Optional[str] = Field(None, description="Mô tả vai trò")


class RoleCreate(RoleBase):
    @field_validator("role_name")
    @classmethod
    def validate_role_name(cls, v: str) -> str:
        return _normalize_and_validate_role_name(v)


class RoleUpdate(BaseModel):
    role_name: Optional[str] = Field(None, min_length=1, max_length=50, description="Tên vai trò mới")
    description: Optional[str] = Field(None, description="Mô tả vai trò mới")

    @field_validator("role_name")
    @classmethod
    def validate_role_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        return _normalize_and_validate_role_name(v)


class RoleOut(RoleBase):
    role_id: int
    is_active: bool = True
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
