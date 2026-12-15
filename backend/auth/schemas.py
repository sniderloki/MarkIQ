from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    business: str = Field(min_length=2, max_length=180)
    industry: str = Field(min_length=2, max_length=120)
    business_type: str = Field(min_length=2, max_length=80)
    country: str = Field(min_length=2, max_length=100)
    location: str | None = Field(default=None, max_length=180)
    company_size: str | None = Field(default=None, max_length=50)
    website: str | None = Field(default=None, max_length=500)
    description: str = Field(min_length=10, max_length=2000)
    target_audience: str = Field(min_length=5, max_length=1000)
    brand_voice: str | None = Field(default=None, max_length=120)
    products_services: str | None = Field(default=None, max_length=2000)
    marketing_goals: list[str] | None = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20)
    password: str = Field(min_length=8, max_length=128)
