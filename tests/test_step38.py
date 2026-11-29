"""المرحلة 38: «تم الاطلاع» لإحالات للعلم، وخيار «أحيله للاطلاع» من نافذة الإجراء."""
import json

from django.core.management import call_command
from django.test import Client, TestCase

from accounts.models import User
from notifications.models import Notification
from subjects.models import Subject
from workflow.models import ReferralRecipient as RR


class InfoFlowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_data", verbosity=0)

    def cl(self, name):
        c = Client(HTTP_HOST="localhost")
        c.force_login(User.objects.get(username=name))
        return c

    def setUp(self):
        rr = RR.objects.filter(is_active_step=True, target_user__username="transfers_emp").exclude(referral__purpose="FOR_INFO").first()
        self.sid = rr.referral.subject_id
        Subject.objects.filter(id=self.sid).update(status="UNDER_REVIEW")
        RR.objects.filter(id=rr.id).update(status="RECEIVED")

    def opts(self, n):
        return json.loads(self.cl(n).get(f"/subjects/{self.sid}/action-options/").content)

    def test_send_ack_and_sender_sees(self):
        o = self.opts("transfers_emp")
        self.assertTrue(o["can_info"] and o["targets"])
        tid = o["targets"][0]["id"]
        r = self.cl("transfers_emp").post(f"/subjects/{self.sid}/action/", {"mode": "for_info", "target_user_ids": [tid], "notes": "للعلم"})
        self.assertTrue(json.loads(r.content)["ok"], r.content)
        rec = RR.objects.get(referral__subject_id=self.sid, referral__purpose="FOR_INFO", target_user_id=tid)
        # لا يصبح صاحب خطوة ولا يتغير المالك
        self.assertEqual(Subject.objects.get(id=self.sid).current_owner.username, "transfers_emp")
        name = User.objects.get(id=tid).username
        page = self.cl(name).get("/subjects/").content.decode()
        self.assertIn("data-af-seen", page)
        r = self.cl(name).post(f"/subjects/{self.sid}/action/", {"mode": "info_ack"})
        self.assertTrue(json.loads(r.content)["ok"], r.content)
        rec.refresh_from_db()
        self.assertEqual(rec.status, "VIEWED_ONLY")
        self.assertNotIn("data-af-seen", self.cl(name).get("/subjects/").content.decode())
        self.assertTrue(Notification.objects.filter(recipient__username="transfers_emp", title__contains="اطّلع").exists())
        ev = json.loads(self.cl("transfers_emp").get(f"/subjects/{self.sid}/timeline-json/").content)["events"]
        self.assertTrue(any("اطّلع" in e["what"] for e in ev))
        # مكرر: آمن
        r = self.cl(name).post(f"/subjects/{self.sid}/action/", {"mode": "info_ack"})
        self.assertTrue(json.loads(r.content)["ok"])

    def test_non_holder_cannot_send(self):
        r = self.cl("settlements_emp").post(f"/subjects/{self.sid}/action/", {"mode": "for_info", "target_user_ids": [1]})
        self.assertIn(r.status_code, (400, 403))


class TopSecretTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("seed_demo_data", verbosity=0)

    def cl(self, name):
        c = Client(HTTP_HOST="localhost")
        c.force_login(User.objects.get(username=name))
        return c

    def test_closed_top_secret_stays_chain_only_and_info_grants_nothing(self):
        from accounts.permissions_layer import CorrespondenceAccessPolicy as P
        s = Subject.objects.get(id=5)
        self.assertTrue(s.confidentiality.overrides_hierarchy)
        Subject.objects.filter(id=5).update(status="CLOSED")
        s.refresh_from_db()
        for n in ("settlements_emp", "housing_emp", "penalties_emp", "settlements_sup"):
            self.assertFalse(P.can_view_subject(User.objects.get(username=n), s), n)
        self.assertTrue(P.can_view_subject(User.objects.get(username="transfers_emp"), s))
        # الإرسال للاطلاع على سري للغاية لا يمنح وصولاً لمن لا يراه
        Subject.objects.filter(id=5).update(status="UNDER_REVIEW")
        before = {u.username for u in User.objects.all() if P.can_view_subject(u, Subject.objects.get(id=5))}
        o = json.loads(self.cl("transfers_emp").get("/subjects/5/action-options/").content)
        for t in o.get("info_targets", []):
            self.assertIn(User.objects.get(id=t["id"]).username, before)

    def test_supervisor_sees_closed_top_secret_in_department(self):
        from accounts.permissions_layer import CorrespondenceAccessPolicy as P
        Subject.objects.filter(id=5).update(status="CLOSED")
        s = Subject.objects.get(id=5)
        sup = User.objects.get(username="transfers_sup")
        self.assertTrue(P.can_view_subject(sup, s))
        self.assertTrue(Subject.objects.filter(id=5).filter(P.get_visible_subjects_q(sup)).exists())
        for n in ("settlements_sup", "penalties_sup", "settlements_emp"):
            u = User.objects.get(username=n)
            self.assertFalse(P.can_view_subject(u, s), n)
            self.assertFalse(Subject.objects.filter(id=5).filter(P.get_visible_subjects_q(u)).exists(), n)
