import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:gallery_zone/features/marketplace/data/passport_topics.dart';
import 'package:gallery_zone/features/marketplace/screens/passport_topic_screen.dart';

void main() {
  for (final topic in passportTopics) {
    testWidgets('the ${topic.title} topic renders its title', (tester) async {
      await tester.pumpWidget(
        MaterialApp(home: PassportTopicScreen(topic: topic)),
      );
      expect(find.widgetWithText(AppBar, topic.title), findsOneWidget);
      expect(find.text(topic.headline), findsOneWidget);
    });
  }

  testWidgets('the index opens a topic, and Next moves on from it', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(400, 2000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const MaterialApp(home: PassportTopicsScreen()));
    expect(passportTopics.map((t) => t.title), [
      'Identity',
      'Certificate',
      'Provenance',
      'Legacy',
    ]);

    await tester.tap(find.text('Identity'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Next: Certificate'));
    await tester.pumpAndSettle();
    expect(find.widgetWithText(AppBar, 'Certificate'), findsOneWidget);

    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.text('What is a passport?'), findsOneWidget);
  });
}
