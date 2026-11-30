"""صلاحية التطبيقات (الوحدات): من يرى أي تطبيق، وحجب الروابط المباشرة بدون صلاحية."""
from django.core.exceptions import PermissionDenied

from .app_registry import APPS

# مسارات مشتركة لا تتبع تطبيقاً (الدخول وإدارة الحسابات وشاشة التطبيقات والملفات الثابتة).
EXEMPT_PREFIXES = ("/accounts/", "/apps/", "/static/", "/media/", "/django-admin/")


def all_keys():
    return [a["key"] for a in APPS]


def module_for_path(path: str):
    for a in APPS:
        if any(path.startswith(p) for p in a.get("prefixes", ())):
            return a["key"]
    for a in APPS:
        if a.get("catch_all"):
            return a["key"]
    return None


def user_module_keys(user) -> list:
    """مفاتيح التطبيقات المتاحة للمستخدم: المدير يرى الكل، ومن لم تُحدَّد له قائمة يرى الافتراضي."""
    if not getattr(user, "is_authenticated", False):
        return []
    if user.is_superuser or getattr(user, "is_system_admin", False):
        return all_keys()
    raw = getattr(user, "allowed_modules", None)
    if raw is None:
        return [a["key"] for a in APPS if a.get("default")]
    chosen = {x for x in raw.split(",") if x}
    return [k for k in all_keys() if k in chosen]


class ModuleAccessMiddleware:
    """يمنع فتح مسار تطبيق لا يملك المستخدم صلاحيته حتى بالرابط المباشر."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        return self.get_response(request)

    def process_view(self, request, view_func, view_args, view_kwargs):
        user = getattr(request, "user", None)
        path = request.path
        if user is None or not user.is_authenticated or path.startswith(EXEMPT_PREFIXES):
            return None
        key = module_for_path(path)
        if key and key not in user_module_keys(user):
            raise PermissionDenied("ليس لديك صلاحية الوصول إلى هذا التطبيق.")
        return None
