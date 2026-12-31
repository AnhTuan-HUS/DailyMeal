from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import relationship

from app.core.database import Base


def _utcnow_naive() -> datetime:
    """Trả về UTC naive datetime (tương thích TIMESTAMP WITHOUT TIME ZONE, không dùng utcnow deprecated)."""
    return datetime.now(timezone.utc).replace(tzinfo=None)


# =========================================================
# 1. CÁC THỰC THỂ CHÍNH (STRONG ENTITIES)
# =========================================================


class Role(Base):
    __tablename__ = "role"

    role_id = Column(Integer, primary_key=True)
    role_name = Column(String(50), unique=True, nullable=False)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, server_default=text("true"), nullable=False)

    users = relationship("User", back_populates="role")
    role_permissions = relationship(
        "RolePermission",
        back_populates="role",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class Permission(Base):
    __tablename__ = "permission"

    permission_id = Column(Integer, primary_key=True)
    permission_name = Column(String(100), unique=True, nullable=False)
    description = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, server_default=text("true"), nullable=False)

    role_permissions = relationship(
        "RolePermission",
        back_populates="permission",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class User(Base):
    __tablename__ = "users"

    user_id = Column(Integer, primary_key=True)
    email = Column(String(255), unique=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    user_name = Column(String(100), nullable=False)
    avatar_url = Column(Text, nullable=True)
    created_at = Column(DateTime, default=_utcnow_naive, server_default=func.now(), nullable=False)
    role_id = Column(Integer, ForeignKey("role.role_id"), nullable=False)

    role = relationship("Role", back_populates="users")
    eating_profiles = relationship(
        "EatingProfile", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    available_ingredients = relationship(
        "AvailableIngredient", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    shopping_lists = relationship(
        "ShoppingList", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    meal_histories = relationship(
        "MealHistory", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    meal_plan_items = relationship(
        "MealPlanItem", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )
    favorites = relationship(
        "FavoriteRecipe", back_populates="user", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        Index("idx_users_role_id", "role_id"),
    )


class EatingProfile(Base):
    __tablename__ = "eating_profile"

    profile_id = Column(Integer, primary_key=True)
    profile_name = Column(String(100), nullable=False)
    birth_year = Column(Integer, nullable=True)
    sex = Column(String(10), nullable=True)
    activity_level = Column(String(20), default="LIGHT", server_default=text("'LIGHT'"), nullable=False)
    is_child = Column(Boolean, default=False, server_default=text("false"), nullable=False)
    is_elderly = Column(Boolean, default=False, server_default=text("false"), nullable=False)
    spice_level = Column(Integer, default=2, server_default=text("2"), nullable=False)
    created_at = Column(DateTime, default=_utcnow_naive, server_default=func.now(), nullable=False)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)

    user = relationship("User", back_populates="eating_profiles")
    restrictions = relationship(
        "ProfileIngredientRestriction",
        back_populates="profile",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    __table_args__ = (
        CheckConstraint("birth_year IS NULL OR (birth_year >= 1900 AND birth_year <= 2100)", name="chk_eating_profile_birth_year"),
        CheckConstraint("sex IS NULL OR sex IN ('MALE', 'FEMALE')", name="chk_eating_profile_sex"),
        CheckConstraint("activity_level IN ('LIGHT', 'MODERATE', 'HEAVY')", name="chk_eating_profile_activity_level"),
        CheckConstraint("spice_level >= 0 AND spice_level <= 5", name="chk_eating_profile_spice"),
        Index("idx_eating_profile_user_id", "user_id"),
    )


class DishType(Base):
    __tablename__ = "dish_type"

    dish_type_id = Column(Integer, primary_key=True)
    dish_type_name = Column(String(100), unique=True, nullable=False)

    recipes = relationship("Recipe", back_populates="dish_type")


class CookingMethod(Base):
    __tablename__ = "cooking_method"

    cooking_method_id = Column(Integer, primary_key=True)
    method_code = Column(String(50), unique=True, nullable=False)
    method_name = Column(String(100), nullable=False)
    description = Column(Text, nullable=True)

    recipes = relationship("Recipe", back_populates="cooking_method")


class Ingredient(Base):
    __tablename__ = "ingredient"

    ingredient_id = Column(Integer, primary_key=True)
    code = Column(String(20), unique=True, nullable=False)
    ingredient_name = Column(String(150), nullable=False)
    food_group = Column(String(100), nullable=False)
    market_stall = Column(
        String(100),
        default="Quầy gia vị & đồ khô",
        server_default=text("'Quầy gia vị & đồ khô'"),
        nullable=False,
    )
    waste_rate_percent = Column(Numeric(5, 2), default=0.0, server_default=text("0.0"), nullable=False)
    price_per_100g = Column(Numeric(12, 2), default=0.0, server_default=text("0.0"), nullable=False)
    price_source = Column(String(100), nullable=True)
    price_updated_at = Column(Date, nullable=True)
    description = Column(Text, nullable=True)
    image_url = Column(Text, nullable=True)

    recipes = relationship("RecipeIngredient", back_populates="ingredient", passive_deletes=True)
    nutrients = relationship(
        "IngredientNutrient", back_populates="ingredient", cascade="all, delete-orphan", passive_deletes=True
    )
    unit_conversions = relationship(
        "IngredientUnitConversion", back_populates="ingredient", cascade="all, delete-orphan", passive_deletes=True
    )
    available_in = relationship(
        "AvailableIngredient", back_populates="ingredient", cascade="all, delete-orphan", passive_deletes=True
    )
    in_shopping_lists = relationship(
        "ShoppingListItem", back_populates="ingredient", cascade="all, delete-orphan", passive_deletes=True
    )
    restrictions = relationship(
        "ProfileIngredientRestriction", back_populates="ingredient", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        CheckConstraint("waste_rate_percent >= 0.0 AND waste_rate_percent <= 100.0", name="chk_ingredient_waste_rate"),
        CheckConstraint("price_per_100g >= 0", name="chk_ingredient_price_per_100g"),
        Index("idx_ingredient_food_group", "food_group"),
        Index(
            "idx_ingredient_name_trgm",
            "ingredient_name",
            postgresql_using="gin",
            postgresql_ops={"ingredient_name": "gin_trgm_ops"},
        ),
    )


class Recipe(Base):
    __tablename__ = "recipe"

    recipe_id = Column(Integer, primary_key=True)
    recipe_name = Column(String(200), nullable=False)
    description = Column(Text, nullable=True)
    instructions = Column(Text, nullable=False)
    cooking_time = Column(Integer, default=20, nullable=False)
    servings = Column(Integer, default=1, server_default=text("1"), nullable=False)
    image_url = Column(Text, nullable=True)
    source_url = Column(Text, nullable=True)
    dish_type_id = Column(Integer, ForeignKey("dish_type.dish_type_id"), nullable=False)
    cooking_method_id = Column(Integer, ForeignKey("cooking_method.cooking_method_id"), nullable=False)

    dish_type = relationship("DishType", back_populates="recipes")
    cooking_method = relationship("CookingMethod", back_populates="recipes")
    recipe_ingredients = relationship(
        "RecipeIngredient", back_populates="recipe", cascade="all, delete-orphan", passive_deletes=True
    )
    steps = relationship(
        "RecipeStep",
        back_populates="recipe",
        cascade="all, delete-orphan",
        order_by="RecipeStep.step_number",
        passive_deletes=True,
    )
    in_meal_histories = relationship(
        "MealHistoryRecipe", back_populates="recipe", cascade="all, delete-orphan", passive_deletes=True
    )
    in_meal_plans = relationship(
        "MealPlanItem", back_populates="recipe", cascade="all, delete-orphan", passive_deletes=True
    )
    favorited_by = relationship(
        "FavoriteRecipe", back_populates="recipe", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        CheckConstraint("cooking_time >= 0", name="chk_recipe_cooking_time"),
        CheckConstraint("servings > 0", name="chk_recipe_servings"),
        Index("idx_recipe_dish_cooking", "dish_type_id", "cooking_method_id"),
        Index("idx_recipe_cooking_time", "cooking_time"),
        Index(
            "idx_recipe_name_trgm",
            "recipe_name",
            postgresql_using="gin",
            postgresql_ops={"recipe_name": "gin_trgm_ops"},
        ),
    )


class Nutrient(Base):
    __tablename__ = "nutrient"

    nutrient_id = Column(Integer, primary_key=True)
    nutrient_name = Column(String(100), unique=True, nullable=False)
    unit = Column(String(20), default="g", server_default=text("'g'"), nullable=False)
    description = Column(Text, nullable=True)

    ingredient_nutrients = relationship(
        "IngredientNutrient", back_populates="nutrient", cascade="all, delete-orphan", passive_deletes=True
    )


class ShoppingList(Base):
    __tablename__ = "shopping_list"

    shopping_list_id = Column(Integer, primary_key=True)
    list_name = Column(String(150), nullable=False)
    created_at = Column(DateTime, default=_utcnow_naive, server_default=func.now(), nullable=False)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)

    user = relationship("User", back_populates="shopping_lists")
    items = relationship(
        "ShoppingListItem", back_populates="shopping_list", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        Index("idx_shopping_list_user", "user_id"),
    )


class MealHistory(Base):
    __tablename__ = "meal_history"

    history_id = Column(Integer, primary_key=True)
    meal_name = Column(String(200), nullable=False)
    cooked_at = Column(DateTime, default=_utcnow_naive, server_default=func.now(), nullable=False)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)

    user = relationship("User", back_populates="meal_histories")
    recipes = relationship(
        "MealHistoryRecipe", back_populates="history", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        Index("idx_meal_history_user_date", "user_id", cooked_at.desc()),
    )


# =========================================================
# 2. THỰC THỂ YẾU (WEAK ENTITY)
# =========================================================


class RecipeStep(Base):
    __tablename__ = "recipe_step"

    step_id = Column(Integer, primary_key=True)
    recipe_id = Column(Integer, ForeignKey("recipe.recipe_id", ondelete="CASCADE"), nullable=False)
    step_number = Column(Integer, nullable=False)
    instruction_text = Column(Text, nullable=False)
    image_url = Column(Text, nullable=True)

    recipe = relationship("Recipe", back_populates="steps")

    __table_args__ = (
        CheckConstraint("step_number > 0", name="chk_step_number"),
        UniqueConstraint("recipe_id", "step_number", name="uq_recipe_step"),
    )


# =========================================================
# 3. BẢNG KẾT HỢP NHIỀU - NHIỀU (ASSOCIATIVE ENTITIES)
# =========================================================


class RolePermission(Base):
    __tablename__ = "role_permission"

    role_id = Column(Integer, ForeignKey("role.role_id", ondelete="CASCADE"), primary_key=True)
    permission_id = Column(Integer, ForeignKey("permission.permission_id", ondelete="CASCADE"), primary_key=True)

    role = relationship("Role", back_populates="role_permissions")
    permission = relationship("Permission", back_populates="role_permissions")


class ProfileIngredientRestriction(Base):
    __tablename__ = "profile_ingredient_restriction"

    profile_id = Column(Integer, ForeignKey("eating_profile.profile_id", ondelete="CASCADE"), primary_key=True)
    ingredient_id = Column(Integer, ForeignKey("ingredient.ingredient_id", ondelete="CASCADE"), primary_key=True)
    restriction_type = Column(String(20), nullable=False)

    profile = relationship("EatingProfile", back_populates="restrictions")
    ingredient = relationship("Ingredient", back_populates="restrictions")

    __table_args__ = (
        CheckConstraint("restriction_type IN ('ALLERGY', 'CANNOT_EAT', 'DISLIKE')", name="chk_restriction_type"),
    )


class IngredientNutrient(Base):
    __tablename__ = "ingredient_nutrient"

    ingredient_id = Column(Integer, ForeignKey("ingredient.ingredient_id", ondelete="CASCADE"), primary_key=True)
    nutrient_id = Column(Integer, ForeignKey("nutrient.nutrient_id", ondelete="CASCADE"), primary_key=True)
    nutrient_amount = Column(Numeric(12, 4), nullable=False)

    ingredient = relationship("Ingredient", back_populates="nutrients")
    nutrient = relationship("Nutrient", back_populates="ingredient_nutrients")

    __table_args__ = (
        CheckConstraint("nutrient_amount >= 0", name="chk_nutrient_amount"),
    )


class IngredientUnitConversion(Base):
    __tablename__ = "ingredient_unit_conversion"

    ingredient_id = Column(Integer, ForeignKey("ingredient.ingredient_id", ondelete="CASCADE"), primary_key=True)
    unit = Column(String(30), primary_key=True)
    grams_per_unit = Column(Numeric(10, 2), nullable=False)

    ingredient = relationship("Ingredient", back_populates="unit_conversions")

    __table_args__ = (
        CheckConstraint("grams_per_unit > 0", name="chk_grams_per_unit"),
    )


class RecipeIngredient(Base):
    __tablename__ = "recipe_ingredient"

    recipe_id = Column(Integer, ForeignKey("recipe.recipe_id", ondelete="CASCADE"), primary_key=True)
    ingredient_id = Column(Integer, ForeignKey("ingredient.ingredient_id", ondelete="RESTRICT"), primary_key=True)
    quantity = Column(Numeric(10, 2), nullable=False)
    unit = Column(String(30), nullable=False)

    recipe = relationship("Recipe", back_populates="recipe_ingredients")
    ingredient = relationship("Ingredient", back_populates="recipes")

    __table_args__ = (
        CheckConstraint("quantity > 0", name="chk_recipe_ingredient_quantity"),
        Index("idx_recipe_ingredient_ingredient_id", "ingredient_id"),
    )


class AvailableIngredient(Base):
    __tablename__ = "available_ingredient"

    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True)
    ingredient_id = Column(Integer, ForeignKey("ingredient.ingredient_id", ondelete="CASCADE"), primary_key=True)
    quantity = Column(Numeric(10, 2), nullable=False)
    unit = Column(String(30), nullable=False)
    expiry_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=_utcnow_naive, server_default=func.now(), nullable=False)

    user = relationship("User", back_populates="available_ingredients")
    ingredient = relationship("Ingredient", back_populates="available_in")

    __table_args__ = (
        CheckConstraint("quantity >= 0", name="chk_available_ingredient_quantity"),
        Index("idx_available_expiry", "user_id", "expiry_date"),
    )


class ShoppingListItem(Base):
    __tablename__ = "shopping_list_item"

    shopping_list_id = Column(Integer, ForeignKey("shopping_list.shopping_list_id", ondelete="CASCADE"), primary_key=True)
    ingredient_id = Column(Integer, ForeignKey("ingredient.ingredient_id", ondelete="CASCADE"), primary_key=True)
    quantity = Column(Numeric(10, 2), nullable=False)
    unit = Column(String(30), nullable=False)
    is_purchased = Column(Boolean, default=False, server_default=text("false"), nullable=False)
    is_added_to_fridge = Column(Boolean, default=False, server_default=text("false"), nullable=False)

    shopping_list = relationship("ShoppingList", back_populates="items")
    ingredient = relationship("Ingredient", back_populates="in_shopping_lists")

    __table_args__ = (
        CheckConstraint("quantity > 0", name="chk_shopping_list_item_quantity"),
    )


class MealHistoryRecipe(Base):
    __tablename__ = "meal_history_recipe"

    history_id = Column(Integer, ForeignKey("meal_history.history_id", ondelete="CASCADE"), primary_key=True)
    recipe_id = Column(Integer, ForeignKey("recipe.recipe_id", ondelete="CASCADE"), primary_key=True)

    history = relationship("MealHistory", back_populates="recipes")
    recipe = relationship("Recipe", back_populates="in_meal_histories")


class FavoriteRecipe(Base):
    __tablename__ = "favorite_recipe"

    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), primary_key=True)
    recipe_id = Column(Integer, ForeignKey("recipe.recipe_id", ondelete="CASCADE"), primary_key=True)
    created_at = Column(DateTime, default=_utcnow_naive, server_default=func.now(), nullable=False)

    user = relationship("User", back_populates="favorites")
    recipe = relationship("Recipe", back_populates="favorited_by")

    __table_args__ = (
        Index("idx_favorite_recipe_user", "user_id", created_at.desc()),
    )


class MealPlanItem(Base):
    __tablename__ = "meal_plan_item"

    plan_item_id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.user_id", ondelete="CASCADE"), nullable=False)
    plan_date = Column(Date, nullable=False)
    meal_type = Column(String(20), nullable=False)
    recipe_id = Column(Integer, ForeignKey("recipe.recipe_id", ondelete="CASCADE"), nullable=False)
    dish_role = Column(String(20), default="main", server_default=text("'main'"), nullable=False)
    servings = Column(Integer, default=1, server_default=text("1"), nullable=False)
    sort_order = Column(Integer, default=0, server_default=text("0"), nullable=False)
    created_at = Column(DateTime, default=_utcnow_naive, server_default=func.now(), nullable=False)
    updated_at = Column(
        DateTime,
        default=_utcnow_naive,
        onupdate=_utcnow_naive,
        server_default=func.now(),
        nullable=False,
    )

    user = relationship("User", back_populates="meal_plan_items")
    recipe = relationship("Recipe", back_populates="in_meal_plans")

    __table_args__ = (
        CheckConstraint("meal_type IN ('breakfast', 'lunch', 'dinner')", name="chk_meal_plan_meal_type"),
        CheckConstraint("dish_role IN ('breakfast', 'main', 'soup', 'side')", name="chk_meal_plan_dish_role"),
        CheckConstraint("servings BETWEEN 1 AND 20", name="chk_meal_plan_servings"),
        CheckConstraint("sort_order >= 0", name="chk_meal_plan_sort_order"),
        UniqueConstraint("user_id", "plan_date", "meal_type", "recipe_id", name="uq_meal_plan_user_date_meal_recipe"),
        Index("idx_meal_plan_user_date_meal", "user_id", "plan_date", "meal_type", "sort_order"),
        Index("idx_meal_plan_recipe_id", "recipe_id"),
    )
