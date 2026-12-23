# Simple LIFO (last-in, first-out) stack used by Reverse and DFS solvers
class Stack:
    def __init__(self):
        # items stores stacked values; the end of the list is the top
        self.items = []

    # Add an item to the top of the stack
    def push(self, item):
        self.items.append(item)

    # Remove and return the item at the top of the stack
    def pop(self):
        if self.isEmpty():
            raise IndexError("Cannot pop from an empty stack")
        return self.items.pop()

    # Look at the top item without removing it
    def peek(self):
        if self.isEmpty():
            raise IndexError("Cannot peek at an empty stack")
        return self.items[-1]

    # Check if the stack has no items left
    def isEmpty(self):
        return len(self.items) == 0

    # Return how many items are currently in the stack
    def getSize(self):
        return len(self.items)

    # Remove all items from the stack
    def clear(self):
        self.items = []

    # Return a copy of the items from bottom to top
    def toList(self):
        return list(self.items)


if __name__ == "__main__":
    s = Stack()
    assert s.isEmpty()
    assert s.getSize() == 0

    s.push("U")
    s.push("R")
    s.push("F")
    assert not s.isEmpty()
    assert s.getSize() == 3
    assert s.peek() == "F"
    assert s.toList() == ["U", "R", "F"]

    assert s.pop() == "F"
    assert s.pop() == "R"
    assert s.toList() == ["U"]
    assert s.getSize() == 1

    s.clear()
    assert s.isEmpty()

    try:
        s.pop()
        raise AssertionError("Expected IndexError on empty pop")
    except IndexError:
        pass

    print("Stack checks OK")
