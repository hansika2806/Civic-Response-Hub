from django.urls import path

from . import views

urlpatterns = [
    path("health", views.health, name="health"),
    path("classify", views.classify, name="classify"),
    path("analytics/summary", views.analytics_summary, name="analytics-summary"),
]
