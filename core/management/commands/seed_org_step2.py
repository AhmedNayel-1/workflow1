"""الخطوة 2 من الهيكل: إعادة الربط، أقسام تحت كل إدارة عامة، وقيادة وموظفون مباشرون لكل وحدة جديدة.
آمن للتكرار. لا يمس الحسابات أو الأدوار. بيانات الموظفين هنا تجريبية (بدون حساب دخول) وتُستبدل بالحقيقية."""
from datetime import date

from django.core.management.base import BaseCommand
from django.db import transaction
from django.db.models import ProtectedError

from organization.models import Employee, OrgUnit, OrgUnitType, PositionAssignment

HR_NAME = "قطاع الشئون الادارية والموارد البشرية"
HEAD_TITLE = {"GROUP_HEAD": "رئيس قطاعات", "SECTOR": "رئيس قطاع", "GENERAL_DIR": "مدير عام", "DEPT": "مدير إدارة", "SECTION": "رئيس قسم"}


class Command(BaseCommand):
    help = "الخطوة 2: إعادة ربط القطاعات القديمة، أقسام لكل إدارة عامة، وقيادة وموظف مباشر لكل وحدة جديدة."

    @transaction.atomic
    def handle(self, *a, **k):
        U = {u.code: u for u in OrgUnit.objects.all()}
        # 1) استبدال نواب الرئيس الفارغين برؤساء المجموعات
        removed = 0
        for u in list(OrgUnit.objects.filter(code__startswith="UNIT_VICE_")):
            if u.employees.exists() or PositionAssignment.objects.filter(org_unit=u).exists() or u.children.exists():
                continue
            try:
                u.delete(); removed += 1
            except ProtectedError:
                u.is_active = False; u.save(update_fields=["is_active"])
        # 2) إعادة ربط القطاعات القديمة تحت رؤساء المجموعات (parent فقط)
        moved = 0
        hr = U.get("UNIT_HR_SECTOR")
        for code, gcode in (("UNIT_PROD_SECTOR", "X_GRP_PROD"), ("UNIT_FIN_HR_SECTOR", "X_GRP_FINADM"), ("UNIT_HR_SECTOR", "X_GRP_FINADM"),
                            ("UNIT_PERSONNEL_GD", "UNIT_HR_SECTOR"), ("UNIT_ADMIN_GD", "UNIT_HR_SECTOR")):
            u, g = U.get(code), U.get(gcode)
            if u and g and u.parent_id != g.id:
                u.parent = g; u.save(update_fields=["parent"]); moved += 1
        # دمج قطاع "الشئون الادارية والموارد البشرية" (من الإكسيل) في قطاع الموارد البشرية القديم
        dup = OrgUnit.objects.filter(code="X_SEC_ADM_HR").first()
        if hr is not None and dup is not None:
            OrgUnit.objects.filter(parent=dup).update(parent=hr)
            Employee.objects.filter(current_unit=dup, employee_number__startswith="ORG-X_SEC_ADM_HR-").delete()
            if not dup.employees.exists() and not dup.children.exists():
                dup.delete(); moved += 1
        if hr is not None and hr.name != HR_NAME:
            hr.name = HR_NAME; hr.save(update_fields=["name"])
        # 3) أقسام تحت كل إدارة عامة جديدة
        t_sec, _ = OrgUnitType.objects.get_or_create(code="SECTION", defaults={"name": "قسم", "level_order": 5})
        made = 0
        for gd in list(OrgUnit.objects.filter(code__startswith="X_", unit_type__code="GENERAL_DIR")):
            for i, nm in ((1, "القسم الأول"), (2, "القسم الثاني")):
                _, c = OrgUnit.objects.get_or_create(code=f"{gd.code}_S{i}", defaults={"name": nm, "unit_type": t_sec, "sector": gd.sector, "parent": gd})
                made += int(c)
        # 4) قيادة + موظف مباشر لكل وحدة جديدة (X_)
        emps = 0
        for u in OrgUnit.objects.filter(code__startswith="X_").select_related("unit_type", "parent"):
            title = HEAD_TITLE.get(u.unit_type.code, "مدير")
            if u.unit_type.code == "GENERAL_DIR" and u.code.endswith(("_S1", "_S2")):
                title = HEAD_TITLE["SECTION"]
            base = u.name if len(u.name) < 90 else u.name[:90]
            if u.unit_type.code == "SECTION":
                base = f"{u.name} - {u.parent.name[:70]}"
            head, c1 = Employee.objects.get_or_create(
                employee_number=f"ORG-{u.code}-H",
                defaults={"full_name": f"شاغل {title} (تجريبي)", "job_title": title, "current_unit": u})
            Employee.objects.get_or_create(
                employee_number=f"ORG-{u.code}-E1",
                defaults={"full_name": "موظف (تجريبي)", "job_title": "موظف", "current_unit": u})
            if c1:
                emps += 2
                PositionAssignment.objects.create(employee=head, org_unit=u, position_title=title, start_date=date.today(), is_current=True)
            if u.manager_employee_id is None:
                u.manager_employee = head; u.save(update_fields=["manager_employee"])
        self.stdout.write(f"محذوف نواب: {removed}، مُعاد ربطها: {moved}، أقسام جديدة: {made}، موظفون جدد: {emps}")
