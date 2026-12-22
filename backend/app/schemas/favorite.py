from datetime import datetime
from pydantic import BaseModel, ConfigDict

from app.schemas.recipe import RecipeOut


class FavoriteRecipeOut(BaseModel):
    """Thông tin một món ăn trong danh sách yêu thích của người dùng."""

    recipe_id: int
    created_at: datetime
    recipe: RecipeOut

    model_config = ConfigDict(from_attributes=True)
